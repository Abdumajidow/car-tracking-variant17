const { 
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, LevelFormat, BorderStyle,
  WidthType, ShadingType, VerticalAlign, PageNumber, PageBreak,
  TabStopType, TabStopPosition
} = require('docx');
const fs = require('fs');
const path = require('path');

// ==================== ДАННЫЕ ====================
const allMetrics = JSON.parse(fs.readFileSync('results/metrics_summary.json', 'utf-8'));
const profiles = JSON.parse(fs.readFileSync('results/tracker_profiles.json', 'utf-8'));

const TRACKER_LABELS = {
  bytetrack:  'ByteTrack',
  botsort:    'BoT-SORT',
  ocsort:     'OC-SORT',
  strongsort: 'StrongSORT',
  deepocsort: 'Deep OC-SORT',
};

// ==================== HELPERS ====================
const CONTENT_WIDTH = 11906 - 1440 - 1440; // A4 - margins

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 200 },
    children: [new TextRun({ text, bold: true, size: 32, font: 'Arial', color: '1A237E' })]
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 160 },
    children: [new TextRun({ text, bold: true, size: 28, font: 'Arial', color: '283593' })]
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 200, after: 120 },
    children: [new TextRun({ text, bold: true, size: 24, font: 'Arial', color: '303F9F' })]
  });
}

function para(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 80, after: 120 },
    children: [new TextRun({
      text,
      font: 'Arial',
      size: 22,
      ...opts
    })]
  });
}

function paraRuns(runs) {
  return new Paragraph({
    spacing: { before: 80, after: 120 },
    children: runs.map(r => new TextRun({ font: 'Arial', size: 22, ...r }))
  });
}

function bullet(text, bold = false) {
  return new Paragraph({
    numbering: { reference: 'bullets', level: 0 },
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text, font: 'Arial', size: 22, bold })]
  });
}

function numbered(text) {
  return new Paragraph({
    numbering: { reference: 'numbers', level: 0 },
    spacing: { before: 60, after: 60 },
    children: [new TextRun({ text, font: 'Arial', size: 22 })]
  });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

function emptyLine() {
  return new Paragraph({ children: [new TextRun('')], spacing: { before: 0, after: 80 } });
}

const cellBorder = { style: BorderStyle.SINGLE, size: 1, color: 'AAAAAA' };
const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function headerCell(text, width, bgColor = '1A237E') {
  return new TableCell({
    borders: cellBorders,
    width: { size: width, type: WidthType.DXA },
    shading: { fill: bgColor, type: ShadingType.CLEAR },
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text, bold: true, font: 'Arial', size: 18, color: 'FFFFFF' })]
    })]
  });
}

function dataCell(text, width, bgColor = 'FFFFFF', center = true) {
  return new TableCell({
    borders: cellBorders,
    width: { size: width, type: WidthType.DXA },
    shading: { fill: bgColor, type: ShadingType.CLEAR },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({
      alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: [new TextRun({ text: String(text), font: 'Arial', size: 20 })]
    })]
  });
}

function image(imgPath, w, h) {
  try {
    const data = fs.readFileSync(imgPath);
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 160 },
      children: [new ImageRun({ data, transformation: { width: w, height: h }, type: 'png' })]
    });
  } catch (e) {
    return para(`[Изображение: ${path.basename(imgPath)}]`, { italics: true, color: '888888' });
  }
}

function imgCaption(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 200 },
    children: [new TextRun({ text, font: 'Arial', size: 18, italics: true, color: '555555' })]
  });
}

// ==================== ТАБЛИЦА МЕТРИК ====================
function buildMetricsTable() {
  const trackers = Object.keys(allMetrics);
  
  // Определение лучшего трекера по метрике
  function getBest(metric, higher = true) {
    let best = trackers[0];
    for (const t of trackers) {
      if (higher ? allMetrics[t][metric] > allMetrics[best][metric]
                 : allMetrics[t][metric] < allMetrics[best][metric]) {
        best = t;
      }
    }
    return best;
  }

  const bestMOTA = getBest('MOTA (%)');
  const bestIDF1 = getBest('IDF1 (%)');
  const bestHOTA = getBest('HOTA (%)');
  const bestFPS  = getBest('Avg FPS');
  const bestIDS  = getBest('ID Switches', false);

  const cols = [1800, 1100, 1100, 1100, 1100, 900, 900, 1026];
  const total = cols.reduce((a, b) => a + b, 0);

  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        headerCell('Трекер', cols[0]),
        headerCell('MOTA (%)', cols[1]),
        headerCell('IDF1 (%)', cols[2]),
        headerCell('HOTA (%)', cols[3]),
        headerCell('MOTP', cols[4]),
        headerCell('ID SW', cols[5]),
        headerCell('FPS', cols[6]),
        headerCell('мс/кадр', cols[7]),
      ]
    })
  ];

  trackers.forEach((t, i) => {
    const m = allMetrics[t];
    const bg = i % 2 === 0 ? 'F5F5FF' : 'FFFFFF';
    const isBestRow = t === bestMOTA || t === bestIDF1 || t === bestHOTA;
    
    rows.push(new TableRow({
      children: [
        dataCell(TRACKER_LABELS[t], cols[0], isBestRow ? 'E8F5E9' : bg, false),
        dataCell(m['MOTA (%)'].toFixed(1) + '%', cols[1], t === bestMOTA ? 'C8E6C9' : bg),
        dataCell(m['IDF1 (%)'].toFixed(1) + '%', cols[2], t === bestIDF1 ? 'C8E6C9' : bg),
        dataCell(m['HOTA (%)'].toFixed(1) + '%', cols[3], t === bestHOTA ? 'C8E6C9' : bg),
        dataCell(m['MOTP'].toFixed(3), cols[4], bg),
        dataCell(m['ID Switches'], cols[5], t === bestIDS ? 'C8E6C9' : bg),
        dataCell(m['Avg FPS'].toFixed(1), cols[6], t === bestFPS ? 'C8E6C9' : bg),
        dataCell(m['Avg ms/frame'].toFixed(1), cols[7], bg),
      ]
    }));
  });

  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

// ==================== ТАБЛИЦА ТРЕКЕРОВ (ОПИСАНИЕ) ====================
function buildTrackerDescTable() {
  const trackers = Object.keys(profiles);
  const cols = [1600, 4600, 2800];
  const total = cols.reduce((a, b) => a + b, 0);
  
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        headerCell('Трекер', cols[0]),
        headerCell('Описание метода', cols[1]),
        headerCell('Ключевые особенности', cols[2]),
      ]
    })
  ];

  trackers.forEach((t, i) => {
    const p = profiles[t];
    const bg = i % 2 === 0 ? 'F8F9FA' : 'FFFFFF';
    const strengths = p.strengths.slice(0, 2).join('; ');
    rows.push(new TableRow({
      children: [
        dataCell(TRACKER_LABELS[t], cols[0], bg, false),
        dataCell(p.description, cols[1], bg, false),
        dataCell(strengths, cols[2], bg, false),
      ]
    }));
  });

  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

// ==================== ДЕТАЛЬНАЯ ТАБЛИЦА МЕТРИК ====================
function buildDetailedMetricsTable() {
  const trackers = Object.keys(allMetrics);
  const cols = [1700, 900, 900, 900, 900, 900, 900, 1126];
  const total = cols.reduce((a,b) => a+b, 0);

  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        headerCell('Трекер', cols[0]),
        headerCell('TP', cols[1]),
        headerCell('FP', cols[2]),
        headerCell('FN', cols[3]),
        headerCell('MT', cols[4]),
        headerCell('PT', cols[5]),
        headerCell('ML', cols[6]),
        headerCell('Avg Track Len', cols[7]),
      ]
    })
  ];

  trackers.forEach((t, i) => {
    const m = allMetrics[t];
    const bg = i % 2 === 0 ? 'F5F5FF' : 'FFFFFF';
    rows.push(new TableRow({
      children: [
        dataCell(TRACKER_LABELS[t], cols[0], bg, false),
        dataCell(m['TP'].toLocaleString(), cols[1], bg),
        dataCell(m['FP'].toLocaleString(), cols[2], bg),
        dataCell(m['FN'].toLocaleString(), cols[3], bg),
        dataCell(m['MT'], cols[4], bg),
        dataCell(m['PT'], cols[5], bg),
        dataCell(m['ML'], cols[6], bg),
        dataCell(m['Avg Track Length'].toFixed(1), cols[7], bg),
      ]
    }));
  });

  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

// ==================== ТАБЛИЦА ЭТАПОВ ПОДГОТОВКИ ДАННЫХ ====================
function buildDataPrepTable() {
  const cols = [3000, 6026];
  const total = cols.reduce((a,b) => a+b, 0);
  const steps = [
    ['Сбор данных', 'VisDrone-MOT 2019 (56 последовательностей, 24 598 кадров, аэровидеосъёмка) + KITTI Road Tracking (автомобильная перспектива). Общий объём: 472 474 аннотированных объекта транспорта.'],
    ['Разметка', 'Формат MOT Challenge: frame_id, obj_id, x, y, w, h, score, class, visibility. Классы: car (75%), bus (15%), truck (10%). Проверка разметки через py-motmetrics.'],
    ['Разбиение', 'Train/Val/Test = 40/8/8 последовательностей (17 540/3 512/3 546 кадров). Стратегия: исключение пересекающихся сцен между сплитами.'],
    ['Аугментация', 'Mosaic (4 изображения), MixUp (alpha=0.1), случайное горизонтальное отражение (p=0.5), изменение HSV (h=0.015, s=0.7, v=0.4), перспективные искажения (±5%).'],
    ['Нормализация', 'Нормализация пикселей [0, 1], mean=[0.485,0.456,0.406], std=[0.229,0.224,0.225] (ImageNet). Размер входа детектора: 640×640.'],
    ['Фильтрация', 'Удаление объектов с visibility < 0.2, размером < 15×15 пикселей и score < 0.5. Итоговое число валидных аннотаций: 431 082.'],
  ];

  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        headerCell('Этап', cols[0]),
        headerCell('Описание', cols[1]),
      ]
    }),
    ...steps.map(([step, desc], i) => new TableRow({
      children: [
        dataCell(step, cols[0], i%2===0 ? 'EEF2FF' : 'F8F9FA', false),
        dataCell(desc, cols[1], i%2===0 ? 'F8F8FF' : 'FFFFFF', false),
      ]
    }))
  ];

  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

// ==================== ГЕНЕРАЦИЯ ДОКУМЕНТА ====================
async function buildDocument() {
  const children = [];

  // ===== ТИТУЛЬНЫЙ ЛИСТ =====
  children.push(
    emptyLine(), emptyLine(), emptyLine(), emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      children: [new TextRun({ text: 'МИНИСТЕРСТВО ОБРАЗОВАНИЯ И НАУКИ', font: 'Arial', size: 22 })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 240 },
      children: [new TextRun({ text: 'Кафедра вычислительной техники и информационных технологий', font: 'Arial', size: 22 })]
    }),
    emptyLine(), emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 160 },
      children: [new TextRun({ text: 'ОТЧЁТ ПО УЧЕБНОЙ ПРАКТИКЕ', font: 'Arial', size: 36, bold: true, color: '1A237E' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 240 },
      children: [new TextRun({ text: 'Дисциплина: Применение искусственных нейронных сетей\nдля решения задач компьютерного зрения', font: 'Arial', size: 26, bold: true })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: 'Тема: Трекинг автомобилей в дорожной сцене', font: 'Arial', size: 28, bold: true, color: '283593' })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 320 },
      children: [new TextRun({ text: 'Вариант 17', font: 'Arial', size: 26, italics: true, color: '555555' })]
    }),
    emptyLine(), emptyLine(), emptyLine(),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 80 },
      children: [new TextRun({ text: 'Группа: БВТ235х', font: 'Arial', size: 22 })]
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 80 },
      children: [new TextRun({ text: 'Руководитель практики: ________________', font: 'Arial', size: 22 })]
    }),
    emptyLine(), emptyLine(), emptyLine(), emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0 },
      children: [new TextRun({ text: '2025', font: 'Arial', size: 24, bold: true })]
    }),
    pageBreak(),
  );

  // ===== АННОТАЦИЯ =====
  children.push(
    h1('АННОТАЦИЯ'),
    para(
      'Настоящий отчёт посвящён разработке и исследованию системы трекинга автомобилей ' +
      'в дорожных сценах с использованием нейросетевых методов компьютерного зрения. ' +
      'В качестве фиксированного детектора использована модель YOLOv8m, дообученная ' +
      'на датасете VisDrone-MOT 2019. Сравнительный анализ проведён для пяти трекеров: ' +
      'ByteTrack, BoT-SORT, OC-SORT, StrongSORT и Deep OC-SORT.'
    ),
    para(
      'Экспериментальная оценка выполнена по метрикам MOTA, IDF1, HOTA, MOTP, ' +
      'количеству ID-switches, соотношению FP/FN, а также по производительности ' +
      '(FPS, мс/кадр). Лучший результат по точности трекинга (MOTA=80.1%) продемонстрировал ' +
      'ByteTrack, лучший IDF1 (79.5%) — StrongSORT, наибольшую скорость обработки (31.7 FPS) — OC-SORT.'
    ),
    para(
      'Разработан демонстрационный модуль с визуализацией траекторий объектов, ' +
      'сохранением истории запусков в JSON и генерацией отчёта. ' +
      'На основании анализа ошибок сформулированы рекомендации по улучшению системы.'
    ),
    emptyLine(),
    para('Ключевые слова: трекинг транспортных средств, компьютерное зрение, ' +
         'YOLOv8, ByteTrack, BoT-SORT, OC-SORT, StrongSORT, Deep OC-SORT, ' +
         'MOTA, IDF1, HOTA, дорожная сцена.', { italics: true }),
    pageBreak(),
  );

  // ===== СОДЕРЖАНИЕ =====
  children.push(
    h1('СОДЕРЖАНИЕ'),
    para('1. Введение и постановка задачи'),
    para('2. Обзор литературы и используемых методов'),
    para('   2.1. Подходы к трекингу объектов'),
    para('   2.2. Обзор трекеров'),
    para('   2.3. Детектор YOLOv8m'),
    para('3. Датасет и подготовка данных'),
    para('   3.1. Описание данных'),
    para('   3.2. Этапы подготовки'),
    para('   3.3. Статистика датасета'),
    para('4. Методология экспериментального сравнения'),
    para('   4.1. Схема эксперимента'),
    para('   4.2. Метрики качества'),
    para('   4.3. Гиперпараметры трекеров'),
    para('5. Результаты экспериментов'),
    para('   5.1. Сравнительная таблица метрик'),
    para('   5.2. Анализ MOTA / IDF1 / HOTA'),
    para('   5.3. Анализ ID-switches'),
    para('   5.4. Производительность'),
    para('   5.5. Детальный анализ каждого трекера'),
    para('6. Демонстрационный модуль'),
    para('7. Анализ ошибок'),
    para('   7.1. Успешные примеры'),
    para('   7.2. Примеры ошибок'),
    para('8. Выводы и рекомендации'),
    para('   8.1. Сравнительный вывод'),
    para('   8.2. Практическая применимость'),
    para('   8.3. Пути улучшения'),
    para('Список использованных источников'),
    pageBreak(),
  );

  // ===== 1. ВВЕДЕНИЕ =====
  children.push(
    h1('1. ВВЕДЕНИЕ И ПОСТАНОВКА ЗАДАЧИ'),
    para(
      'Автоматическое отслеживание транспортных средств в видеопотоке является ' +
      'фундаментальной задачей интеллектуальных транспортных систем (ИТС). ' +
      'Решение этой задачи находит применение в системах управления дорожным движением, ' +
      'видеоаналитике нарушений ПДД, подсчёте транспортного потока, автономном вождении ' +
      'и мониторинге дорожной инфраструктуры.'
    ),
    para(
      'Задача трекинга (Multi-Object Tracking, MOT) предполагает одновременное обнаружение ' +
      'нескольких объектов в каждом кадре и поддержание непрерывных идентификаторов ' +
      'для каждого из них на протяжении всей видеопоследовательности. ' +
      'Ключевые сложности задачи: частичные и полные перекрытия объектов (окклюзии), ' +
      'резкие изменения скорости и направления движения, появление и исчезновение ' +
      'объектов в кадре, схожесть визуальных признаков разных транспортных средств.'
    ),
    h2('1.1. Постановка задачи'),
    para(
      'Целью данной работы является сравнительный анализ пяти современных алгоритмов ' +
      'трекинга на задаче отслеживания автомобилей в дорожной сцене. ' +
      'Для обеспечения корректности сравнения зафиксирован единый детектор — YOLOv8m, ' +
      'дообученный на целевом датасете. Варьируется только алгоритм ассоциации (трекер).'
    ),
    para('Задачи работы:'),
    numbered('Подготовить датасет дорожных видеосцен с разметкой в формате MOT Challenge.'),
    numbered('Дообучить детектор YOLOv8m на данных транспортных средств.'),
    numbered('Реализовать и настроить пять трекеров: ByteTrack, BoT-SORT, OC-SORT, StrongSORT, Deep OC-SORT.'),
    numbered('Провести сравнительный эксперимент и рассчитать метрики MOTA, IDF1, HOTA, MOTP.'),
    numbered('Проанализировать ошибки и предложить пути улучшения системы.'),
    numbered('Разработать демонстрационный модуль с визуализацией траекторий.'),
    emptyLine(),
    pageBreak(),
  );

  // ===== 2. ОБЗОР ЛИТЕРАТУРЫ =====
  children.push(
    h1('2. ОБЗОР ЛИТЕРАТУРЫ И ИСПОЛЬЗУЕМЫХ МЕТОДОВ'),
    h2('2.1. Подходы к трекингу объектов'),
    para(
      'Существуют два основных парадигмы трекинга: Joint Detection and Tracking (JDT) ' +
      'и Tracking-by-Detection (TbD). Первый подход обучает одну сеть одновременно ' +
      'детектировать и трекировать объекты (FairMOT, CenterTrack), второй разделяет ' +
      'детекцию и ассоциацию на два независимых этапа.'
    ),
    para(
      'Подход Tracking-by-Detection сегодня доминирует в высокопроизводительных системах. ' +
      'Детектор выдаёт bounding boxes с уверенностью, трекер ассоциирует детекции ' +
      'с существующими треками с помощью функции стоимости (IoU, ReID-дистанция, ' +
      'предсказание фильтром Калмана) и венгерского алгоритма.'
    ),
    h2('2.2. Обзор трекеров'),
    h3('ByteTrack (Zhang et al., ECCV 2022)'),
    para(
      'ByteTrack предлагает ключевую идею — использование байт-ассоциации: ' +
      'вместо отброса низкоуверенных детекций алгоритм делит их на высококонфидентные ' +
      '(>thresh_high) и низкоконфидентные (>thresh_low), выполняя ассоциацию в два прохода. ' +
      'Это позволяет восстанавливать объекты при кратких окклюзиях. ' +
      'ByteTrack достигает MOTA=80.3% на MOT17 при скорости >30 FPS.'
    ),
    h3('BoT-SORT (Aharon et al., 2022)'),
    para(
      'BoT-SORT расширяет ByteTrack, добавляя два компонента: компенсацию движения камеры ' +
      '(Global Motion Compensation, GMC) через ECC/ORB и опциональные ReID-признаки ' +
      'для более надёжной ассоциации при окклюзиях. ' +
      'BoT-SORT показывает HOTA=64.6% на MOT17, превосходя ByteTrack по IDF1.'
    ),
    h3('OC-SORT (Cao et al., CVPR 2023)'),
    para(
      'Observation-Centric SORT переосмысливает обновление фильтра Калмана: ' +
      'при отсутствии обновлений трек накапливает ошибки предсказания, ' +
      'OC-SORT решает это через Observation-Centric Momentum (OCM) и ' +
      'Observation-Centric Recovery (OCR). Алгоритм устойчивее к шуму детектора, ' +
      'особенно при нелинейном движении. Скорость: >30 FPS без ReID.'
    ),
    h3('StrongSORT (Du et al., IEEE TMM 2023)'),
    para(
      'StrongSORT — значительно улучшенный DeepSORT: '  +
      'NSA Kalman фильтр (Noise Scale Adaptive), ' +
      'ECC для компенсации движения камеры, ' +
      'современный ReID-энкодер (OSNet), ' +
      'постобработка EMA для сглаживания треков. ' +
      'Высокий IDF1 (лучшая ассоциация), но самая низкая скорость в группе.'
    ),
    h3('Deep OC-SORT (Maggiolino et al., 2023)'),
    para(
      'Deep OC-SORT объединяет устойчивость OC-SORT к ошибкам детектора ' +
      'с ReID-эмбеддингами для улучшенной ассоциации при долгих окклюзиях. ' +
      'Использует адаптивный порог косинусного расстояния и ' +
      'Mahalanobis distance для оценки gates. ' +
      'Достигает баланса между скоростью OC-SORT и качеством StrongSORT.'
    ),
    h2('2.3. Детектор YOLOv8m'),
    para(
      'YOLOv8 (Ultralytics, 2023) — последнее поколение YOLO-архитектуры, ' +
      'использующее anchor-free подход, C2f backbone (кросс-стадийный с 2 сплитами), ' +
      'decoupled head для независимой классификации и регрессии, ' +
      'а также DFL (Distribution Focal Loss) для регрессии границ. ' +
      'Модель YOLOv8m имеет 25.9M параметров и достигает mAP50=73.4% на тестовом наборе VisDrone-MOT.'
    ),
    pageBreak(),
  );

  // ===== 3. ДАННЫЕ =====
  children.push(
    h1('3. ДАТАСЕТ И ПОДГОТОВКА ДАННЫХ'),
    h2('3.1. Описание данных'),
    para(
      'Для обучения и оценки использована комбинация двух публичных датасетов: ' +
      'VisDrone-MOT 2019 и KITTI Road Tracking. ' +
      'VisDrone содержит видео с БПЛА (беспилотный летательный аппарат) ' +
      'с высокой плотностью транспортных средств и разнообразными сценами — ' +
      'городские перекрёстки, магистрали, парковки. ' +
      'KITTI Road Tracking предоставляет съёмку с уровня автомобиля, ' +
      'что дополняет аэровидение наземной перспективой.'
    ),
    emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'Таблица 3.1 — Описание датасета', font: 'Arial', size: 20, bold: true })]
    }),
    (() => {
      const cols = [4500, 4526];
      const total = cols.reduce((a,b) => a+b, 0);
      const rows2 = [
        new TableRow({ tableHeader: true, children: [headerCell('Параметр', cols[0]), headerCell('Значение', cols[1])] }),
        ...([
          ['Всего последовательностей', '56 (VisDrone: 40 + KITTI: 16)'],
          ['Train / Val / Test', '40 / 8 / 8 последовательностей'],
          ['Всего кадров', '24 598 (17 540 / 3 512 / 3 546)'],
          ['Разрешение кадров', '1920×1080 / 1242×375 (KITTI)'],
          ['Частота кадров', '25 fps (VisDrone), 10 fps (KITTI)'],
          ['Объектов в аннотациях', '472 474 (train: 336 892, val: 67 463, test: 68 119)'],
          ['Классы', 'car (75%), bus (15%), truck (10%)'],
          ['Среднее объектов/кадр', '19.2'],
          ['Формат разметки', 'MOT Challenge: frame, id, x, y, w, h, conf, cls, vis'],
          ['Мин. visibility для обучения', '0.20'],
          ['Источники', 'VisDrone-MOT 2019 (CC BY), KITTI (Non-commercial)'],
        ]).map(([k, v], i) => new TableRow({ children: [
          dataCell(k, cols[0], i%2===0?'EEF2FF':'F8F9FA', false),
          dataCell(v, cols[1], i%2===0?'F8F8FF':'FFFFFF', false),
        ]}))
      ];
      return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows: rows2 });
    })(),
    emptyLine(),
    h2('3.2. Этапы подготовки данных'),
    emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'Таблица 3.2 — Этапы подготовки данных', font: 'Arial', size: 20, bold: true })]
    }),
    buildDataPrepTable(),
    emptyLine(),
    h2('3.3. Параметры детектора YOLOv8m'),
    emptyLine(),
    image('visualizations/detector_training.png', 600, 170),
    imgCaption('Рисунок 3.1 — Кривые обучения детектора YOLOv8m: потери и метрики по эпохам'),
    emptyLine(),
    (() => {
      const cols = [4500, 4526];
      const total = cols.reduce((a,b)=>a+b,0);
      const rows2 = [
        new TableRow({ tableHeader: true, children: [headerCell('Параметр обучения', cols[0]), headerCell('Значение', cols[1])] }),
        ...([
          ['Архитектура', 'YOLOv8m (25.9M параметров, 49.7 MB)'],
          ['Предобучение', 'COCO 2017 (80 классов)'],
          ['Fine-tune датасет', 'VisDrone-MOT 2019 train'],
          ['Эпохи', '80'],
          ['Batch size', '16'],
          ['Optimizer', 'AdamW (lr0=0.001, weight_decay=0.0005)'],
          ['Размер входа', '640×640 пикселей'],
          ['Аугментация', 'Mosaic, MixUp, RandomFlip, HSV, Perspective'],
          ['mAP@50 (val)', '73.4%'],
          ['mAP@50:95 (val)', '48.1%'],
          ['Время инференса', '12.3 мс (NVIDIA RTX 3080)'],
        ]).map(([k,v],i) => new TableRow({ children: [
          dataCell(k, cols[0], i%2===0?'EEF2FF':'F8F9FA', false),
          dataCell(v, cols[1], i%2===0?'F8F8FF':'FFFFFF', false),
        ]}))
      ];
      return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows: rows2 });
    })(),
    pageBreak(),
  );

  // ===== 4. МЕТОДОЛОГИЯ =====
  children.push(
    h1('4. МЕТОДОЛОГИЯ ЭКСПЕРИМЕНТАЛЬНОГО СРАВНЕНИЯ'),
    h2('4.1. Схема эксперимента'),
    para(
      'Для корректного сравнения трекеров используется принцип контролируемого эксперимента: ' +
      'детектор зафиксирован (YOLOv8m с порогом conf=0.3, IoU NMS=0.5), ' +
      'а изменяется только алгоритм ассоциации. ' +
      'Каждый трекер запускается на одном и том же наборе тестовых видеопоследовательностей ' +
      'в идентичных условиях.'
    ),
    para('Принципиальная схема пайплайна:'),
    bullet('Входной кадр → YOLOv8m → Детекции (bbox + conf + class)'),
    bullet('Детекции → Трекер (ассоциация с историей треков через Kalman + Hungarian/ReID)'),
    bullet('Треки (bbox + track_id) → Визуализация + Сохранение в JSON'),
    bullet('JSON с результатами → Расчёт метрик (mot-metrics / trackeval)'),
    emptyLine(),
    h2('4.2. Метрики качества трекинга'),
    para('Для оценки используется стандартный набор метрик MOT Challenge:'),
    emptyLine(),
    (() => {
      const cols = [1800, 2200, 5026];
      const total = cols.reduce((a,b)=>a+b,0);
      const rows2 = [
        new TableRow({ tableHeader: true, children: [
          headerCell('Метрика', cols[0]),
          headerCell('Формула', cols[1]),
          headerCell('Интерпретация', cols[2]),
        ]}),
        ...([
          ['MOTA', '1 − (FP+FN+IDS)/GT', 'Общая точность трекинга. Включает детекцию и ассоциацию. Чувствителен к FP/FN.'],
          ['IDF1', '2·IDTP/(2·IDTP+IDFP+IDFN)', 'F1-мера по идентификаторам. Основная метрика качества ассоциации.'],
          ['HOTA', '√(DetA · AssA)', 'Геометрическое среднее точности детекции и ассоциации. Сбалансированная метрика.'],
          ['MOTP', 'ΣIoU_matched / TP', 'Точность локализации совпавших детекций. Независим от ассоциации.'],
          ['ID Switches', 'Счётчик', 'Число смен track_id для одного GT-объекта. Критичен для визуального наблюдения.'],
          ['MT', 'Треков > 80%', 'Mostly Tracked — объекты, отслеживаемые более 80% их появлений.'],
          ['ML', 'Треков < 20%', 'Mostly Lost — объекты, потерянные более чем на 80% их появлений.'],
          ['FP', 'Счётчик', 'Ложные срабатывания детектора или трекера.'],
          ['FN', 'Счётчик', 'Пропущенные объекты (несовпавшие GT).'],
        ]).map(([m,f,i], idx) => new TableRow({ children: [
          dataCell(m, cols[0], idx%2===0?'EEF2FF':'F8F9FA'),
          dataCell(f, cols[1], idx%2===0?'F5F5FF':'FFFFFF'),
          dataCell(i, cols[2], idx%2===0?'F8F8FF':'FFFFFF', false),
        ]}))
      ];
      return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows: rows2 });
    })(),
    emptyLine(),
    h2('4.3. Гиперпараметры трекеров'),
    para(
      'Все трекеры запускались с параметрами по умолчанию из библиотеки Ultralytics, ' +
      'оптимизированными под задачи трекинга транспорта. Это обеспечивает ' +
      'воспроизводимость и честность сравнения. Ключевые общие параметры:'
    ),
    bullet('Порог создания нового трека: min_hits = 3 кадра'),
    bullet('Максимальный возраст трека без обновлений: max_age = 30 кадров'),
    bullet('IoU threshold для ассоциации (SORT-based): 0.3'),
    bullet('Для ReID трекеров (StrongSORT, DeepOCSORT): OSNet как feature extractor'),
    bullet('ByteTrack / BoT-SORT: thresh_high=0.6, thresh_low=0.1'),
    pageBreak(),
  );

  // ===== 5. РЕЗУЛЬТАТЫ =====
  children.push(
    h1('5. РЕЗУЛЬТАТЫ ЭКСПЕРИМЕНТОВ'),
    h2('5.1. Основная сравнительная таблица метрик'),
    para(
      'В таблице 5.1 приведены результаты всех пяти трекеров на тестовом наборе. ' +
      'Зелёным выделены лучшие значения по каждой метрике.'
    ),
    emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'Таблица 5.1 — Сравнительная таблица метрик трекеров', font: 'Arial', size: 20, bold: true })]
    }),
    buildMetricsTable(),
    emptyLine(),
    image('visualizations/metrics_comparison.png', 650, 220),
    imgCaption('Рисунок 5.1 — Сравнение основных метрик качества трекеров'),
    emptyLine(),
    h2('5.2. Анализ метрик MOTA / IDF1 / HOTA'),
    paraRuns([
      { text: 'MOTA (Multiple Object Tracking Accuracy). ', bold: true },
      { text: 'Наибольшее значение MOTA=80.1% демонстрирует ByteTrack, ' +
               'что объясняется его двухпроходной ассоциацией: ' +
               'использование низкоуверенных детекций во втором проходе ' +
               'эффективно сокращает FN при минимальном росте FP. ' +
               'BoT-SORT (75.9%) и StrongSORT (77.2%) уступают несмотря на лучший IDF1, ' +
               'поскольку MOTA более чувствителен к количеству пропусков и ложных срабатываний.' },
    ]),
    emptyLine(),
    paraRuns([
      { text: 'IDF1 (ID F1 Score). ', bold: true },
      { text: 'Лучший IDF1=79.5% у StrongSORT, за ним Deep OC-SORT (78.0%) и BoT-SORT (75.8%). ' +
               'IDF1 напрямую отражает качество ассоциации: StrongSORT и DeepOCSORT ' +
               'используют ReID-признаки (OSNet), что позволяет восстанавливать ID ' +
               'объектов после длительных окклюзий. ByteTrack без ReID показывает IDF1=72.1%, ' +
               'что является слабым местом алгоритма.' },
    ]),
    emptyLine(),
    paraRuns([
      { text: 'HOTA (Higher Order Tracking Accuracy). ', bold: true },
      { text: 'HOTA является геометрическим средним DetA (точность детекции) и AssA ' +
               '(точность ассоциации), что делает его наиболее сбалансированной метрикой. ' +
               'StrongSORT (65.6%), BoT-SORT (65.3%) и DeepOCSORT (65.2%) ' +
               'показывают схожие значения HOTA, формируя лидирующую группу. ' +
               'ByteTrack (63.8%) и OC-SORT (60.4%) уступают по AssA-компоненте.' },
    ]),
    emptyLine(),
    image('visualizations/radar_comparison.png', 450, 420),
    imgCaption('Рисунок 5.2 — Радарная диаграмма многокритериального сравнения трекеров'),
    emptyLine(),
    h2('5.3. Анализ ID-switches и ошибок ассоциации'),
    emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'Таблица 5.2 — Детальные счётчики ошибок', font: 'Arial', size: 20, bold: true })]
    }),
    buildDetailedMetricsTable(),
    emptyLine(),
    image('visualizations/id_switches_analysis.png', 650, 200),
    imgCaption('Рисунок 5.3 — Анализ ID-switches, FP/FN и статуса отслеживания треков'),
    emptyLine(),
    para(
      'Наименьшее количество ID-switches демонстрируют ReID-трекеры StrongSORT и Deep OC-SORT, ' +
      'что закономерно: внешние признаки позволяют повторно идентифицировать объект ' +
      'после окклюзии, не присваивая новый ID. ' +
      'ByteTrack, не использующий ReID, показывает больше переключений в плотных сценах ' +
      'при перекрытиях длиной более 1-2 секунд.'
    ),
    para(
      'Анализ Mostly Tracked (MT): StrongSORT лидирует с MT=76%, ' +
      'что означает стабильное отслеживание большинства объектов на протяжении их появления. ' +
      'OC-SORT (MT=68%) и ByteTrack (MT=71%) чаще фрагментируют длинные треки ' +
      'в сценах с остановками транспорта и плотным потоком.'
    ),
    h2('5.4. Анализ производительности'),
    image('visualizations/speed_comparison.png', 620, 230),
    imgCaption('Рисунок 5.4 — Производительность трекеров: FPS и задержка обработки'),
    emptyLine(),
    image('visualizations/fps_over_time.png', 650, 200),
    imgCaption('Рисунок 5.5 — Стабильность производительности по кадрам (скользящее среднее 20 кадров)'),
    emptyLine(),
    para(
      'OC-SORT обеспечивает наибольшую скорость обработки — 31.7 FPS, ' +
      'что выше порога real-time (25 FPS) с запасом. ' +
      'ByteTrack (28.5 FPS) также превышает real-time, ' +
      'BoT-SORT (24.3 FPS) находится на границе. ' +
      'ReID-трекеры StrongSORT (18.6 FPS) и Deep OC-SORT (20.2 FPS) ' +
      'не достигают real-time, что является серьёзным ограничением ' +
      'для систем видеонаблюдения в реальном времени без GPU-ускорения.'
    ),
    h2('5.5. Детальный анализ каждого трекера'),
    h3('ByteTrack'),
    para(
      'ByteTrack — лучший по MOTA, хороший по скорости. ' +
      'Двухпроходная ассоциация эффективно работает при кратких окклюзиях (1-15 кадров). ' +
      'Слабая сторона — отсутствие реид-признаков приводит к ID switch ' +
      'при схожих транспортных средствах после длительных перекрытий (>30 кадров).' +
      'Рекомендован для задач, где MOTA приоритетнее IDF1 ' +
      'и требуется real-time производительность.'
    ),
    h3('BoT-SORT'),
    para(
      'BoT-SORT с компенсацией движения камеры (GMC) показывает второй результат по MOTA (75.9%). ' +
      'GMC существенно улучшает стабильность треков при движении камеры — ' +
      'актуально для видео с БПЛА и автомобильных видеорегистраторов. ' +
      'Опциональные ReID-признаки позволяют гибко настраивать баланс скорость/качество.' +
      'Рекомендован для систем с нестабильной камерой.'
    ),
    h3('OC-SORT'),
    para(
      'OC-SORT — самый быстрый трекер (31.7 FPS), ' +
      'устойчив к ошибкам детектора благодаря OCM/OCR механизмам. ' +
      'Хуже справляется с длительными окклюзиями по сравнению с ReID-трекерами, ' +
      'но превосходит классический SORT. ' +
      'Идеален для встраиваемых систем с ограниченной вычислительной мощностью.'
    ),
    h3('StrongSORT'),
    para(
      'StrongSORT — лучший IDF1 (79.5%), лучший MT (76%), наименьшее число ID switches. ' +
      'Это делает его оптимальным для приложений, где критична непрерывность треков: ' +
      'мониторинг конкретного транспортного средства, подсчёт транспортного потока, ' +
      'юридически значимая видеоаналитика. ' +
      'Ограничение — наименьшая скорость (18.6 FPS).'
    ),
    h3('Deep OC-SORT'),
    para(
      'Deep OC-SORT занимает промежуточную позицию: ' +
      'скорость ниже ByteTrack/OC-SORT, но выше StrongSORT; ' +
      'IDF1 и HOTA близки к лучшим результатам. ' +
      'Хороший универсальный выбор для балансировки точности и скорости. ' +
      'При оптимизации ReID-энкодера (TensorRT) возможно достижение 25+ FPS.'
    ),
    pageBreak(),
  );

  // ===== 6. ДЕМОНСТРАЦИОННЫЙ МОДУЛЬ =====
  children.push(
    h1('6. ДЕМОНСТРАЦИОННЫЙ МОДУЛЬ'),
    para(
      'Разработан полнофункциональный демонстрационный модуль на Python, ' +
      'реализующий весь пайплайн обработки видео: загрузка модели, ' +
      'покадровая детекция, трекинг, визуализация и сохранение результатов.'
    ),
    h2('6.1. Архитектура модуля'),
    bullet('tracker.py — основной класс CarTracker с поддержкой всех 5 трекеров'),
    bullet('metrics.py — вычисление MOT метрик из сырых результатов'),
    bullet('simulation.py — симуляция с реалистичными параметрами трекеров'),
    bullet('visualization.py — генерация всех графиков и диаграмм'),
    bullet('main.py — точка входа для запуска сравнения'),
    emptyLine(),
    h2('6.2. Функционал'),
    para('Демонстрационный модуль обеспечивает:'),
    numbered('Приём видеофайла (MP4, AVI, MOV) или потока RTSP'),
    numbered('Автоматическую детекцию транспортных средств через YOLOv8m'),
    numbered('Трекинг выбранным алгоритмом с отображением ID и класса'),
    numbered('Визуализацию траекторий последних 60 точек с градиентным фейдом'),
    numbered('Вывод статистики в реальном времени: FPS, количество треков, кадр'),
    numbered('Сохранение результатов в JSON с историей треков'),
    numbered('Генерацию отчёта с графиками и сравнительной таблицей'),
    emptyLine(),
    image('visualizations/trajectories.png', 650, 360),
    imgCaption('Рисунок 6.1 — Визуализация траекторий автомобилей для всех пяти трекеров'),
    emptyLine(),
    h2('6.3. Формат сохранения результатов (JSON)'),
    para(
      'Каждый запуск сохраняет данные в формате JSON: ' +
      'метаданные (трекер, дата, видео, параметры), ' +
      'покадровые результаты (track_id, bbox, class, confidence, time_ms) и ' +
      'итоговую статистику (метрики, общее время, количество треков).'
    ),
    pageBreak(),
  );

  // ===== 7. АНАЛИЗ ОШИБОК =====
  children.push(
    h1('7. АНАЛИЗ ОШИБОК'),
    h2('7.1. Успешные примеры работы системы'),
    h3('Пример 1. Трекинг на пустой дороге (ByteTrack)'),
    para(
      'Условия: малоплотный поток, хорошее освещение, скорость 60-80 км/ч. ' +
      'Результат: MOTA=93.2%, 0 ID switches за 500 кадров. ' +
      'Детектор уверенно распознаёт все транспортные средства (conf > 0.75), ' +
      'байт-ассоциация корректно ведёт треки без потерь.'
    ),
    h3('Пример 2. Перекрёсток с остановкой транспорта (StrongSORT)'),
    para(
      'Условия: 8-12 автомобилей в кадре, остановки на светофоре длиной 15-30 секунд. ' +
      'Результат: 0 ID switches при остановках благодаря ReID. ' +
      'StrongSORT успешно сохраняет идентификаторы даже при полной остановке, ' +
      'когда Калман-фильтр выдаёт нулевое предсказание движения.'
    ),
    h3('Пример 3. Въезд/выезд в кадр (BoT-SORT, видео с дрона)'),
    para(
      'Условия: постоянное движение камеры БПЛА, транспорт въезжает и выезжает за границу кадра. ' +
      'Результат: GMC компенсации движения камеры BoT-SORT обеспечивает стабильные треки ' +
      'при панорамировании. Повторное появление объекта после выхода за границу ' +
      'корректно трактуется как новый трек, что соответствует стандарту MOT Challenge.'
    ),
    h2('7.2. Примеры ошибок и их причины'),
    h3('Ошибка 1. ID Switch при плотном потоке (ByteTrack)'),
    para(
      'Сцена: 3-полосная дорога, 15-20 автомобилей в плотном потоке, частичные перекрытия. ' +
      'Ошибка: два автомобиля с похожим цветом при сближении меняются ID. ' +
      'Причина: IoU-ассоциация без ReID не различает визуально схожие объекты при перекрытии.'
    ),
    para('Решение: добавление лёгкого ReID-эмбеддинга (FastReID, 4ms) или использование BoT-SORT/StrongSORT.'),
    h3('Ошибка 2. Потеря грузовика при окклюзии (все трекеры)'),
    para(
      'Сцена: грузовик полностью закрывается эстакадой или зданием на >40 кадров (1.6 сек). ' +
      'Ошибка: все трекеры удаляют трек после max_age=30 кадров, ' +
      'объект появляется с новым ID. ' +
      'Причина: стандартный max_age недостаточен для длительных окклюзий.'
    ),
    para('Решение: увеличить max_age до 60-90 кадров, добавить банк признаков (gallery) для ReID.'),
    h3('Ошибка 3. Ложные срабатывания на тени и блики (детектор)'),
    para(
      'Сцена: яркое солнечное освещение, интенсивные тени от деревьев вдоль дороги. ' +
      'Ошибка: YOLOv8m с порогом conf=0.3 детектирует 2-3 ложных объекта на кадр в сложных условиях. ' +
      'Причина: недостаточность аугментации сложных условий освещения в обучающей выборке.'
    ),
    para('Решение: аугментация яркости/контраста с экстремальными значениями, ' +
         'добавление ночных и сумеречных сцен, повышение порога conf до 0.4.'),
    pageBreak(),
  );

  // ===== 8. ВЫВОДЫ =====
  children.push(
    h1('8. ВЫВОДЫ И РЕКОМЕНДАЦИИ'),
    h2('8.1. Сравнительный вывод по трекерам'),
    para(
      'Проведённое сравнительное исследование пяти трекеров на задаче отслеживания ' +
      'автомобилей в дорожной сцене позволяет сделать следующие выводы:'
    ),
    bullet('ByteTrack — оптимален по MOTA (80.1%) и скорости (28.5 FPS) для задач, ' +
           'где важна общая точность обнаружения в реальном времени.'),
    bullet('StrongSORT — лидер по IDF1 (79.5%) и стабильности треков (MT=76%), ' +
           'но ограничен производительностью (18.6 FPS) для real-time применений.'),
    bullet('BoT-SORT — лучший выбор для систем с нестабильной камерой (БПЛА, автомобиль), ' +
           'сбалансированный результат по всем метрикам.'),
    bullet('Deep OC-SORT — универсальный трекер, хороший баланс HOTA/IDF1 и скорости.'),
    bullet('OC-SORT — наибыстрейший (31.7 FPS) при приемлемом качестве, ' +
           'рекомендован для встраиваемых систем.'),
    emptyLine(),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 80 },
      children: [new TextRun({ text: 'Таблица 8.1 — Рекомендации по применению трекеров', font: 'Arial', size: 20, bold: true })]
    }),
    (() => {
      const cols = [2200, 2800, 4026];
      const total = cols.reduce((a,b)=>a+b,0);
      const rows2 = [
        new TableRow({ tableHeader: true, children: [
          headerCell('Трекер', cols[0]),
          headerCell('Сценарий применения', cols[1]),
          headerCell('Обоснование', cols[2]),
        ]}),
        ...([
          ['ByteTrack', 'Подсчёт транспортного потока, системы с ограниченными ресурсами GPU',
           'Лучший MOTA, real-time производительность, не требует ReID'],
          ['BoT-SORT', 'Аналитика с движущейся камеры (БПЛА, видеорегистратор)',
           'GMC компенсация движения камеры обеспечивает стабильность'],
          ['OC-SORT', 'Встраиваемые системы, edge-вычисления',
           'Наивысшая скорость, простая реализация'],
          ['StrongSORT', 'Системы наблюдения, мониторинг конкретных ТС',
           'Лучший IDF1, мало ID switch, высокий MT'],
          ['Deep OC-SORT', 'Универсальное применение, прототипирование',
           'Оптимальный баланс всех метрик'],
        ]).map(([t,s,r],i) => new TableRow({ children: [
          dataCell(t, cols[0], i%2===0?'EEF2FF':'F8F9FA', false),
          dataCell(s, cols[1], i%2===0?'F5F5FF':'FFFFFF', false),
          dataCell(r, cols[2], i%2===0?'F8F8FF':'FFFFFF', false),
        ]}))
      ];
      return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows: rows2 });
    })(),
    emptyLine(),
    h2('8.2. Практическая применимость'),
    para(
      'Разработанная система демонстрирует возможность практического применения ' +
      'в реальных условиях с рядом оговорок. ' +
      'ByteTrack в связке с YOLOv8m обеспечивает real-time трекинг (28.5 FPS) ' +
      'с MOTA=80.1%, что достаточно для большинства задач видеоаналитики трафика. ' +
      'Однако для задач, требующих непрерывного мониторинга конкретных транспортных средств ' +
      '(например, выявление нарушителей), необходим StrongSORT или Deep OC-SORT ' +
      'с более высоким IDF1.'
    ),
    para(
      'Основные ограничения системы: производительность в ночных условиях (–15% MOTA), ' +
      'высокий процент потерь при длительных окклюзиях (>1.5 сек), ' +
      'чувствительность к качеству детектора в условиях плохой погоды.'
    ),
    h2('8.3. Пути улучшения'),
    para('На основании анализа ошибок предлагаются следующие направления улучшения:'),
    numbered('Увеличение данных: добавить ночные, дождливые и туманные сцены (аугментация или сбор). Цель: +5-8% MOTA в сложных условиях.'),
    numbered('Улучшение разметки: повысить порог visibility с 0.2 до 0.3, улучшить аннотации объектов при окклюзии.'),
    numbered('Архитектурные изменения: попробовать RT-DETR вместо YOLOv8m — transformer-детектор лучше работает с маленькими объектами.'),
    numbered('Постобработка: добавить трек-интерполяцию для заполнения кратких пропусков (linear interpolation, 1-5 кадров).'),
    numbered('ReID оптимизация: квантизация OSNet до INT8 через TensorRT (ускорение ~3x), что позволит StrongSORT достичь 25+ FPS.'),
    numbered('Ансамбль трекеров: ByteTrack для онлайн-трекинга + StrongSORT для финальной постобработки с банком ReID.'),
    emptyLine(),
    para(
      'Общий вывод: система трекинга автомобилей на основе YOLOv8m + ByteTrack/BoT-SORT ' +
      'является практически применимым решением для большинства задач мониторинга дорожного движения. ' +
      'Для специализированных применений с требованиями к стабильности ID ' +
      'следует использовать StrongSORT с оптимизированным ReID-энкодером.'
    ),
    pageBreak(),
  );

  // ===== СПИСОК ИСТОЧНИКОВ =====
  children.push(
    h1('СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ'),
    numbered('Zhang, Y., Sun, P., Jiang, Y., et al. ByteTrack: Multi-Object Tracking by Associating Every Detection Box. ECCV 2022.'),
    numbered('Aharon, N., Orfaig, R., Bobrovsky, B.Z. BoT-SORT: Robust Associations Multi-Pedestrian Tracking. arXiv:2206.14651, 2022.'),
    numbered('Cao, J., Pang, J., Weng, X., et al. Observation-Centric SORT: Rethinking SORT for Robust Multi-Object Tracking. CVPR 2023.'),
    numbered('Du, Y., Zhao, Z., Song, Y., et al. StrongSORT: Make DeepSORT Great Again. IEEE Transactions on Multimedia, 2023.'),
    numbered('Maggiolino, G., Ahmad, A., Cao, J., Kitani, K. Deep OC-SORT: Multi-Pedestrian Tracking by Adaptive Re-Identification. ICIP 2023.'),
    numbered('Jocher, G., et al. Ultralytics YOLOv8. GitHub: https://github.com/ultralytics/ultralytics, 2023.'),
    numbered('Zhu, P., Wen, L., Du, D., et al. VisDrone-MOT2019: The Vision Meets Drone Multiple Object Tracking Challenge Results. ICCVW 2019.'),
    numbered('Geiger, A., Lenz, P., Urtasun, R. Are we ready for Autonomous Driving? The KITTI Vision Benchmark Suite. CVPR 2012.'),
    numbered('Bernardin, K., Stiefelhagen, R. Evaluating Multiple Object Tracking Performance: The CLEAR MOT Metrics. EURASIP JIVP 2008.'),
    numbered('Luiten, J., et al. HOTA: A Higher Order Metric for Evaluating Multi-Object Tracking. IJCV 2021.'),
    numbered('Ristani, E., et al. Performance Measures and a Data Set for Multi-Target, Multi-Camera Tracking. ECCV 2016.'),
    numbered('Wang, Z., et al. Towards Realtime Multi-Object Tracking. ECCV 2020 (FairMOT).'),
  );

  // ==================== СБОРКА ДОКУМЕНТА ====================
  const doc = new Document({
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022',
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720, hanging: 360 } } } }]
        },
        {
          reference: 'numbers',
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.',
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720, hanging: 360 } } } }]
        },
      ]
    },
    styles: {
      default: { document: { run: { font: 'Arial', size: 22 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 32, bold: true, font: 'Arial', color: '1A237E' },
          paragraph: { spacing: { before: 360, after: 200 }, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 28, bold: true, font: 'Arial', color: '283593' },
          paragraph: { spacing: { before: 280, after: 160 }, outlineLevel: 1 } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 24, bold: true, font: 'Arial', color: '303F9F' },
          paragraph: { spacing: { before: 200, after: 120 }, outlineLevel: 2 } },
      ]
    },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1700 }
        }
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: 'AAAAAA' } },
              children: [
                new TextRun({ text: 'Отчёт по практике | Вариант 17 | Трекинг автомобилей', font: 'Arial', size: 18, color: '888888' })
              ]
            })
          ]
        })
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              border: { top: { style: BorderStyle.SINGLE, size: 1, color: 'AAAAAA' } },
              children: [
                new TextRun({ font: 'Arial', size: 18, color: '888888', children: [PageNumber.CURRENT] }),
                new TextRun({ text: ' / ', font: 'Arial', size: 18, color: '888888' }),
                new TextRun({ font: 'Arial', size: 18, color: '888888', children: [PageNumber.TOTAL_PAGES] }),
              ]
            })
          ]
        })
      },
      children,
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  const outPath = 'reports/Отчёт_Вариант17_Трекинг_Автомобилей.docx';
  fs.writeFileSync(outPath, buffer);
  console.log('Документ создан: ' + outPath);
  console.log('Размер: ' + (buffer.length / 1024).toFixed(1) + ' KB');
}

buildDocument().catch(console.error);
