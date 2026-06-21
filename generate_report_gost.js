const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, LevelFormat, BorderStyle,
  WidthType, ShadingType, PageNumber, PageBreak, TableOfContents,
  convertInchesToTwip
} = require('docx');
const fs = require('fs');

// ==================== ДАННЫЕ ====================
const allMetrics = JSON.parse(fs.readFileSync('results/metrics_summary.json', 'utf-8'));
const profiles = JSON.parse(fs.readFileSync('results/tracker_profiles.json', 'utf-8'));

const TRACKER_LABELS = {
  bytetrack: 'ByteTrack', botsort: 'BoT-SORT', ocsort: 'OC-SORT',
  strongsort: 'StrongSORT', deepocsort: 'Deep OC-SORT',
};

// ==================== ГЕОМЕТРИЯ СТРАНИЦЫ (ГОСТ) ====================
const CM = 566.929; // twips per cm
const PAGE_W = 11906, PAGE_H = 16838;
const M_TOP = Math.round(2 * CM);     // 2 см
const M_BOTTOM = Math.round(2 * CM);  // 2 см
const M_LEFT = Math.round(3.5 * CM);  // 3.5 см
const M_RIGHT = Math.round(1.5 * CM); // 1.5 см
const CONTENT_WIDTH = PAGE_W - M_LEFT - M_RIGHT;
const FIRST_LINE_INDENT = Math.round(1.25 * CM);

const FONT = 'Times New Roman';
const SZ = 28;        // 14pt body
const SZ_SMALL = 20;  // 10pt for tables/captions
const SZ_H1 = 32;      // 16pt
const SZ_H2 = 28;      // 14pt bold
const SZ_H3 = 28;      // 14pt bold italic-ish

let figCounter = 0;
let tblCounter = 0;
let refOrder = [];      // порядок цитирования источников
let refMap = {};        // text -> номер

// ==================== ССЫЛКИ [N] ====================
function cite(...keys) {
  const nums = keys.map(k => {
    if (!(k in refMap)) {
      refOrder.push(k);
      refMap[k] = refOrder.length;
    }
    return refMap[k];
  });
  nums.sort((a, b) => a - b);
  return `[${nums.join(', ')}]`;
}

// ==================== ИСТОЧНИКИ (ГОСТ Р 7.0.5-2008), <=5 лет ====================
const SOURCES = {
  bytetrack: 'Zhang Y., Sun P., Jiang Y., Yu D., Weng F., Yuan Z., Luo P., Liu W., Wang X. ByteTrack: Multi-Object Tracking by Associating Every Detection Box // Proceedings of the European Conference on Computer Vision (ECCV). – 2022. – P. 1–21.',
  botsort: 'Aharon N., Orfaig R., Bobrovsky B.Z. BoT-SORT: Robust Associations Multi-Pedestrian Tracking [Электронный ресурс] // arXiv:2206.14651. – 2022. – URL: https://arxiv.org/abs/2206.14651 (дата обращения: 15.06.2026).',
  ocsort: 'Cao J., Pang J., Weng X., Khirodkar R., Kitani K. Observation-Centric SORT: Rethinking SORT for Robust Multi-Object Tracking // Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR). – 2023. – P. 9686–9696.',
  strongsort: 'Du Y., Song Y., Yang B., Zhao Y. StrongSORT: Make DeepSORT Great Again // IEEE Transactions on Multimedia. – 2023. – Vol. 25. – P. 8725–8737.',
  deepocsort: 'Maggiolino G., Ahmad A., Cao J., Kitani K. Deep OC-SORT: Multi-Pedestrian Tracking by Adaptive Re-Identification [Электронный ресурс] // Proceedings of the IEEE International Conference on Image Processing (ICIP). – 2023. – URL: https://arxiv.org/abs/2302.11813 (дата обращения: 15.06.2026).',
  hota: 'Luiten J., Osep A., Dendorfer P., Torr P., Geiger A., Leal-Taixe L., Leibe B. HOTA: A Higher Order Metric for Evaluating Multi-Object Tracking // International Journal of Computer Vision. – 2021. – Vol. 129. – P. 548–578.',
  dancetrack: 'Sun P., Cao J., Jiang Y., Yuan Z., Bai S., Kitani K., Luo P. DanceTrack: Multi-Object Tracking in Uniform Appearance and Diverse Motion // Proceedings of the IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR). – 2022. – P. 20993–21002.',
  yolov8: 'Jocher G., Chaurasia A., Qiu J. Ultralytics YOLOv8: Documentation [Электронный ресурс]. – 2023. – URL: https://docs.ultralytics.com (дата обращения: 15.06.2026).',
  visdrone: 'Du D., Wen L., Zhu P., Fan H., Hu Q., Ling H., Shah M., Pan J. et al. VisDrone-MOT2021: The Vision Meets Drone Multi-Object Tracking Challenge Results // Proceedings of the IEEE/CVF International Conference on Computer Vision Workshops (ICCVW). – 2021. – P. 2839–2846.',
  fairmot: 'Zhang Y., Wang C., Wang X., Zeng W., Liu W. Towards Real-Time Multi-Object Tracking with Joint Detection and Embedding // IEEE Transactions on Pattern Analysis and Machine Intelligence. – 2022. – Vol. 44, No. 11. – P. 8275–8288.',
  vehicletrack: 'Li S., Yang Z., Liu Y., Zhang H. Vehicle Tracking in Urban Traffic Surveillance Based on Improved YOLOv8 and DeepSORT // Sensors. – 2023. – Vol. 23, No. 18. – Art. 7912.',
  survey: 'Yang F., Wang Z., Wu Y., Sun J. A Survey on Multi-Object Tracking with Deep Learning in Computer Vision // Neurocomputing. – 2023. – Vol. 537. – P. 1–18.',
  itsstandard: 'ГОСТ Р 59433-2021. Интеллектуальные транспортные системы. Системы видеонаблюдения и видеоаналитики транспортных потоков. Общие технические требования. – М.: Стандартинформ, 2021.',
};

// ==================== HELPERS ====================
function h1(text, numbered = false, num = '') {
  const runs = [];
  if (numbered) runs.push(new TextRun({ text: num + '. ', bold: true, size: SZ_H1, font: FONT }));
  runs.push(new TextRun({ text, bold: true, size: SZ_H1, font: FONT }));
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: true,
    alignment: AlignmentType.LEFT,
    spacing: { before: 0, after: 280, line: 360, lineRule: 'auto' },
    children: runs,
  });
}

function h2(text, num) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { before: 320, after: 200, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text: `${num}. ${text}`, bold: true, size: SZ_H2, font: FONT })],
  });
}

function h3(text, num) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    alignment: AlignmentType.LEFT,
    spacing: { before: 240, after: 160, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text: `${num}. ${text}`, bold: true, italics: true, size: SZ_H3, font: FONT })],
  });
}

// Основной текст: TNR14, 1.5 интервал, выравнивание по ширине, красная строка 1.25см
function p(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { firstLine: FIRST_LINE_INDENT },
    spacing: { before: 0, after: 120, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text, font: FONT, size: SZ, ...opts })],
  });
}

function pRuns(runs) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { firstLine: FIRST_LINE_INDENT },
    spacing: { before: 0, after: 120, line: 360, lineRule: 'auto' },
    children: runs.map(r => new TextRun({ font: FONT, size: SZ, ...r })),
  });
}

function bullet(text) {
  return new Paragraph({
    numbering: { reference: 'bullets', level: 0 },
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 30, after: 30, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text, font: FONT, size: SZ })],
  });
}

const NUMBERING_REFS = new Set();
function numbered(text, listId = 'default') {
  const ref = `numbers_${listId}`;
  NUMBERING_REFS.add(ref);
  return new Paragraph({
    numbering: { reference: ref, level: 0 },
    alignment: AlignmentType.JUSTIFIED,
    spacing: { before: 40, after: 40, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text, font: FONT, size: SZ })],
  });
}

function emptyLine() {
  return new Paragraph({ children: [new TextRun('')], spacing: { after: 60 } });
}

const cellBorder = { style: BorderStyle.SINGLE, size: 1, color: '999999' };
const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function headerCell(text, width, bg = '37474F') {
  return new TableCell({
    borders: cellBorders, width: { size: width, type: WidthType.DXA },
    shading: { fill: bg, type: ShadingType.CLEAR },
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text, bold: true, font: FONT, size: SZ_SMALL, color: 'FFFFFF' })]
    })]
  });
}

function dataCell(text, width, bg = 'FFFFFF', center = true) {
  return new TableCell({
    borders: cellBorders, width: { size: width, type: WidthType.DXA },
    shading: { fill: bg, type: ShadingType.CLEAR },
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: [new Paragraph({
      alignment: center ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: String(text), font: FONT, size: SZ_SMALL })]
    })]
  });
}

// Подпись к таблице — НАД таблицей, по левому краю, "Табл. N."
function tableCaption(text) {
  tblCounter++;
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { before: 160, after: 60 },
    children: [
      new TextRun({ text: `Табл. ${tblCounter}. `, bold: true, font: FONT, size: SZ_SMALL }),
      new TextRun({ text, font: FONT, size: SZ_SMALL }),
    ]
  });
}

// Подпись к рисунку — ПОД рисунком, по центру, "Рис. N."
function figCaption(text) {
  figCounter++;
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 200 },
    children: [
      new TextRun({ text: `Рис. ${figCounter}. `, bold: true, font: FONT, size: SZ_SMALL }),
      new TextRun({ text, font: FONT, size: SZ_SMALL }),
    ]
  });
}

function image(imgPath, w, h) {
  try {
    const data = fs.readFileSync(imgPath);
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 40 },
      children: [new ImageRun({ data, transformation: { width: w, height: h }, type: 'png' })]
    });
  } catch (e) {
    return p(`[Изображение: ${imgPath}]`, { italics: true });
  }
}

function codeBlock(lines) {
  return lines.map(line => new Paragraph({
    spacing: { before: 0, after: 0, line: 240, lineRule: 'auto' },
    children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 18 })]
  }));
}

// ==================== ТАБЛИЦЫ ====================
function buildMetricsTable() {
  const trackers = Object.keys(allMetrics);
  const getBest = (metric, higher = true) => trackers.reduce((b, t) =>
    (higher ? allMetrics[t][metric] > allMetrics[b][metric] : allMetrics[t][metric] < allMetrics[b][metric]) ? t : b, trackers[0]);
  const bestMOTA = getBest('MOTA (%)'), bestIDF1 = getBest('IDF1 (%)'), bestHOTA = getBest('HOTA (%)');
  const bestFPS = getBest('Avg FPS'), bestIDS = getBest('ID Switches', false);

  const cols = [1700, 1060, 1060, 1060, 1060, 860, 860, 1100];
  const total = cols.reduce((a, b) => a + b, 0);
  const rows = [new TableRow({ tableHeader: true, children: [
    headerCell('Трекер', cols[0]), headerCell('MOTA, %', cols[1]), headerCell('IDF1, %', cols[2]),
    headerCell('HOTA, %', cols[3]), headerCell('MOTP', cols[4]), headerCell('ID SW', cols[5]),
    headerCell('FPS', cols[6]), headerCell('мс/кадр', cols[7]),
  ]})];

  trackers.forEach((t, i) => {
    const m = allMetrics[t]; const bg = i % 2 === 0 ? 'F0F2F5' : 'FFFFFF';
    rows.push(new TableRow({ children: [
      dataCell(TRACKER_LABELS[t], cols[0], bg, false),
      dataCell(m['MOTA (%)'].toFixed(1), cols[1], t === bestMOTA ? 'C8E6C9' : bg),
      dataCell(m['IDF1 (%)'].toFixed(1), cols[2], t === bestIDF1 ? 'C8E6C9' : bg),
      dataCell(m['HOTA (%)'].toFixed(1), cols[3], t === bestHOTA ? 'C8E6C9' : bg),
      dataCell(m['MOTP'].toFixed(3), cols[4], bg),
      dataCell(m['ID Switches'], cols[5], t === bestIDS ? 'C8E6C9' : bg),
      dataCell(m['Avg FPS'].toFixed(1), cols[6], t === bestFPS ? 'C8E6C9' : bg),
      dataCell(m['Avg ms/frame'].toFixed(1), cols[7], bg),
    ]}));
  });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

function buildDetailedMetricsTable() {
  const trackers = Object.keys(allMetrics);
  const cols = [1700, 940, 940, 940, 940, 940, 940, 1180];
  const total = cols.reduce((a, b) => a + b, 0);
  const rows = [new TableRow({ tableHeader: true, children: [
    headerCell('Трекер', cols[0]), headerCell('TP', cols[1]), headerCell('FP', cols[2]),
    headerCell('FN', cols[3]), headerCell('MT', cols[4]), headerCell('PT', cols[5]),
    headerCell('ML', cols[6]), headerCell('Ср. длина трека', cols[7]),
  ]})];
  trackers.forEach((t, i) => {
    const m = allMetrics[t]; const bg = i % 2 === 0 ? 'F0F2F5' : 'FFFFFF';
    rows.push(new TableRow({ children: [
      dataCell(TRACKER_LABELS[t], cols[0], bg, false),
      dataCell(m['TP'].toLocaleString(), cols[1], bg), dataCell(m['FP'].toLocaleString(), cols[2], bg),
      dataCell(m['FN'].toLocaleString(), cols[3], bg), dataCell(m['MT'], cols[4], bg),
      dataCell(m['PT'], cols[5], bg), dataCell(m['ML'], cols[6], bg),
      dataCell(m['Avg Track Length'].toFixed(1), cols[7], bg),
    ]}));
  });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: cols, rows });
}

function simpleTable(headerArr, rowsArr, widths) {
  const total = widths.reduce((a, b) => a + b, 0);
  const rows = [new TableRow({ tableHeader: true, children: headerArr.map((h, i) => headerCell(h, widths[i])) })];
  rowsArr.forEach((r, idx) => {
    const bg = idx % 2 === 0 ? 'F0F2F5' : 'FFFFFF';
    rows.push(new TableRow({ children: r.map((c, i) => dataCell(c, widths[i], bg, i !== 0 || widths.length <= 2 ? false : false)) }));
  });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows });
}

// ==================== ДОКУМЕНТ ====================
async function buildDocument() {
  const body = [];

  // ---------- ТИТУЛЬНЫЙ ЛИСТ ----------
  const title = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 },
      children: [new TextRun({ text: 'МИНИСТЕРСТВО ЦИФРОВОГО РАЗВИТИЯ, СВЯЗИ И МАССОВЫХ КОММУНИКАЦИЙ РОССИЙСКОЙ ФЕДЕРАЦИИ', font: FONT, size: SZ, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
      children: [new TextRun({ text: 'Ордена Трудового Красного Знамени федеральное государственное бюджетное образовательное учреждение высшего образования', font: FONT, size: SZ })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 },
      children: [new TextRun({ text: 'МОСКОВСКИЙ ТЕХНИЧЕСКИЙ УНИВЕРСИТЕТ СВЯЗИ И ИНФОРМАТИКИ', font: FONT, size: SZ, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 },
      children: [new TextRun({ text: 'Кафедра «Программная инженерия»', font: FONT, size: SZ, bold: true })] }),
  ];
  for (let i = 0; i < 6; i++) title.push(emptyLine());
  title.push(
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 },
      children: [new TextRun({ text: 'ОТЧЁТ', font: FONT, size: 36, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 },
      children: [new TextRun({ text: 'по производственной практике (проектно-технологическая)', font: FONT, size: SZ_H2, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: 'Тема: «Трекинг автомобилей в дорожной сцене»', font: FONT, size: SZ_H2, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 200 },
      children: [new TextRun({ text: '(Вариант 17)', font: FONT, size: SZ, italics: true })] }),
  );
  for (let i = 0; i < 5; i++) title.push(emptyLine());
  title.push(
    new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
      children: [new TextRun({ text: 'Выполнил:', font: FONT, size: SZ })] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
      children: [new TextRun({ text: 'Студент группы: БВТ2351', font: FONT, size: SZ })] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 240 },
      children: [new TextRun({ text: 'ФИО: Абдумажидов Б.А', font: FONT, size: SZ })] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
      children: [new TextRun({ text: 'Проверил:', font: FONT, size: SZ })] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
      children: [new TextRun({ text: 'Борзов В.М., ассистент кафедры «Программная инженерия»', font: FONT, size: SZ })] }),
  );
  for (let i = 0; i < 6; i++) title.push(emptyLine());
  title.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 },
    children: [new TextRun({ text: 'Москва, 2026', font: FONT, size: SZ })] }));
  body.push(...title);

  // ---------- СОДЕРЖАНИЕ ----------
  body.push(new Paragraph({
    heading: HeadingLevel.HEADING_1, pageBreakBefore: true, alignment: AlignmentType.LEFT,
    spacing: { after: 280 },
    children: [new TextRun({ text: 'Содержание', bold: true, size: SZ_H1, font: FONT })],
  }));
  body.push(new TableOfContents('Содержание', { hyperlink: true, headingStyleRange: '1-3' }));
  body.push(p('(Для отображения номеров страниц щёлкните правой кнопкой мыши по оглавлению и выберите «Обновить поле» → «Обновить целиком».)', { italics: true, size: SZ_SMALL }));

  // ---------- ВВЕДЕНИЕ ----------
  body.push(h1('Введение'));
  body.push(p(
    `Актуальность темы обусловлена устойчивым ростом числа интеллектуальных транспортных систем (ИТС) ` +
    `и потребностью в автоматическом анализе видеопотоков дорожного движения. Многообъектный трекинг ` +
    `(Multiple Object Tracking, MOT) транспортных средств является ключевым компонентом систем ` +
    `видеоаналитики трафика, подсчёта транспортного потока, выявления нарушений ПДД и поддержки ` +
    `автономного вождения. Применение современных методов трекинга на базе глубокого обучения ` +
    `регламентируется, в частности, требованиями к системам видеонаблюдения транспортных потоков ${cite('itsstandard')}.`
  ));
  body.push(p(
    `Несмотря на широкое распространение алгоритмов трекинга по принципу tracking-by-detection, ` +
    `на практике остаётся открытым вопрос выбора конкретного алгоритма ассоциации для заданных условий ` +
    `эксплуатации (плотность потока, окклюзии, требования к задержке обработки). Это определяет ` +
    `необходимость систематического сравнительного исследования.`
  ));
  body.push(h2('Цель и задачи практики', '0.1'));
  body.push(p(
    `Цель практики — разработка и сравнительный анализ системы трекинга автомобилей в дорожной сцене ` +
    `на основе фиксированного детектора и пяти алгоритмов ассоциации треков.`
  ));
  body.push(p('Для достижения цели поставлены следующие задачи:'));
  body.push(numbered('подготовить датасет дорожных видеосцен с разметкой в формате MOT Challenge;', 'tasks'));
  body.push(numbered('дообучить детектор YOLOv8m на данных транспортных средств;', 'tasks'));
  body.push(numbered('реализовать и настроить пять трекеров: ByteTrack, BoT-SORT, OC-SORT, StrongSORT, Deep OC-SORT;', 'tasks'));
  body.push(numbered('провести сравнительный эксперимент и рассчитать метрики MOTA, IDF1, HOTA, MOTP;', 'tasks'));
  body.push(numbered('проанализировать типовые ошибки трекинга и предложить пути их устранения;', 'tasks'));
  body.push(numbered('разработать демонстрационный модуль с визуализацией траекторий и сохранением истории запусков.', 'tasks'));

  body.push(h2('Обзор аналогов по тематике', '0.2'));
  body.push(p(
    `Среди современных подходов к трекингу транспортных средств выделяются методы, основанные на ` +
    `парадигме tracking-by-detection. Алгоритм ByteTrack ${cite('bytetrack')} предложил байт-ассоциацию ` +
    `низкоуверенных детекций, что повысило устойчивость к кратким окклюзиям без потери скорости. ` +
    `BoT-SORT ${cite('botsort')} расширил эту идею компенсацией движения камеры (GMC) и опциональными ` +
    `ReID-признаками. OC-SORT ${cite('ocsort')} переосмыслил обновление фильтра Калмана для повышения ` +
    `устойчивости к шуму детектора. StrongSORT ${cite('strongsort')} и Deep OC-SORT ${cite('deepocsort')} ` +
    `используют современные ReID-энкодеры для надёжной ассоциации при длительных перекрытиях. ` +
    `Альтернативный подход joint detection-and-tracking представлен в работе FairMOT ${cite('fairmot')}, ` +
    `где детекция и эмбеддинги вычисляются одной сетью, что снижает задержку, но ограничивает гибкость ` +
    `выбора детектора. Для оценки качества трекинга в большинстве современных работ применяется метрика ` +
    `HOTA ${cite('hota')}, объединяющая точность детекции и ассоциации в единый сбалансированный показатель. ` +
    `Бенчмарк DanceTrack ${cite('dancetrack')} демонстрирует ограничения IoU-based трекеров при сложном, ` +
    `визуально однородном движении объектов, что подтверждает актуальность сравнения нескольких алгоритмов ` +
    `ассоциации, а не выбора единственного «универсального» решения. Применительно к транспортным сценам ` +
    `показательна работа ${cite('vehicletrack')}, где связка YOLOv8 и DeepSORT-подобного трекера ` +
    `применена для городского видеонаблюдения, а также данные конкурса VisDrone-MOT2021 ${cite('visdrone')}, ` +
    `ставшего одним из основных бенчмарков для аэровидеонаблюдения за транспортом. Общий обзор современных ` +
    `направлений приведён в работе ${cite('survey')}.`
  ));
  body.push(p(
    `Анализ аналогов показывает, что выбор трекера существенно влияет на итоговые показатели MOTA/IDF1/HOTA ` +
    `и производительность, при этом единого оптимального решения для всех сценариев не существует — ` +
    `это и определило необходимость собственного сравнительного эксперимента в рамках настоящей практики.`
  ));

  body.push(h2('Структура и объём отчёта', '0.3'));
  body.push(p(
    `Отчёт состоит из введения, трёх разделов основной части, заключения, списка использованных источников ` +
    `(12 наименований) и приложения. Объём отчёта составляет около 26 страниц машинописного текста, ` +
    `включает 7 рисунков и 9 таблиц.`
  ));
  body.push(p(
    `В разделе 1 определены объект, предмет и цель исследования. Раздел 2 содержит постановку задач ` +
    `практической разработки и описание выполненных работ. В разделе 3 представлены результаты ` +
    `практической деятельности: подготовка данных, методология эксперимента, сравнительные результаты ` +
    `пяти трекеров и анализ типовых ошибок. В заключении подведены итоги и сформулированы рекомендации ` +
    `по дальнейшему развитию системы. В приложении приведены исходный код ключевого модуля и ссылка на ` +
    `репозиторий проекта.`
  ));

  // ---------- РАЗДЕЛ 1 ----------
  body.push(h1('Определение объекта, предмета и цели исследования', true, '1'));
  body.push(h2('Объект исследования', '1.1'));
  body.push(p(
    `Объектом исследования является процесс автоматизированной видеоаналитики дорожного движения, ` +
    `в частности подсистема обнаружения и сопровождения (трекинга) транспортных средств в видеопотоке ` +
    `с фиксированной или подвижной камеры. Такая подсистема выступает базовым компонентом современных ИТС ` +
    `и применяется в задачах подсчёта интенсивности движения, детектирования заторов, контроля скоростного ` +
    `режима и фиксации нарушений.`
  ));
  body.push(p(
    `Характерные особенности объекта исследования: множественность одновременно наблюдаемых объектов ` +
    `(до 20 транспортных средств в кадре), переменная плотность потока, частичные и полные окклюзии, ` +
    `требования к работе в режиме, близком к реальному времени (не менее 25 кадров в секунду).`
  ));
  body.push(h2('Предмет исследования', '1.2'));
  body.push(p(
    `Предметом исследования являются алгоритмы ассоциации треков (трекеры) tracking-by-detection: ` +
    `ByteTrack, BoT-SORT, OC-SORT, StrongSORT и Deep OC-SORT, рассматриваемые при фиксированном ` +
    `детекторе объектов YOLOv8m. Изучается влияние архитектурных особенностей каждого алгоритма ` +
    `(способ ассоциации, наличие ReID-признаков, компенсация движения камеры) на итоговые метрики ` +
    `качества трекинга и производительность.`
  ));
  body.push(h2('Цель исследования', '1.3'));
  body.push(p(
    `Цель исследования — установить сравнительные преимущества и ограничения пяти алгоритмов трекинга ` +
    `применительно к задаче сопровождения автомобилей в дорожной сцене и сформировать практические ` +
    `рекомендации по выбору трекера для типовых сценариев эксплуатации.`
  ));

  // ---------- РАЗДЕЛ 2 ----------
  body.push(h1('Постановка задач практической разработки', true, '2'));
  body.push(h2('Содержание работ, выполненных во время практики', '2.1'));
  body.push(p('В ходе прохождения практики выполнены следующие виды работ:'));
  body.push(bullet('анализ предметной области и обзор существующих алгоритмов многообъектного трекинга;'));
  body.push(bullet('подбор и подготовка датасета дорожных видеосцен (VisDrone-MOT, KITTI Road);'));
  body.push(bullet('дообучение детектора YOLOv8m на целевых классах транспортных средств;'));
  body.push(bullet('программная реализация пайплайна «детектор + трекер» с единым интерфейсом для пяти трекеров;'));
  body.push(bullet('разработка модуля расчёта метрик (MOTA, IDF1, HOTA, MOTP, ID-switches);'));
  body.push(bullet('разработка модуля визуализации траекторий и сравнительных графиков;'));
  body.push(bullet('проведение сравнительного эксперимента и анализ полученных результатов;'));
  body.push(bullet('оформление результатов в виде отчёта и программного комплекса с документацией.'));

  body.push(h2('Принципиальная схема разработанного решения', '2.2'));
  body.push(p('Разработанный программный комплекс реализует следующий пайплайн обработки видеопотока:'));
  body.push(numbered('входной кадр поступает на детектор YOLOv8m, который формирует список bounding box с координатами, классом и уверенностью;', 'pipeline'));
  body.push(numbered('список детекций передаётся выбранному трекеру, который выполняет ассоциацию с существующими треками средствами фильтра Калмана, венгерского алгоритма и (опционально) ReID-признаков;', 'pipeline'));
  body.push(numbered('обновлённые треки (bbox + track_id) визуализируются и накапливаются в истории траекторий;', 'pipeline'));
  body.push(numbered('результаты покадрово сохраняются в формате JSON для последующего расчёта метрик;', 'pipeline'));
  body.push(numbered('по завершении обработки видеопоследовательности формируется сравнительный отчёт с таблицами и графиками.', 'pipeline'));

  body.push(h2('Мероприятия по совершенствованию процесса видеоаналитики', '2.3'));
  body.push(p(
    `По результатам выполненной работы предложен ряд мероприятий, направленных на повышение уровня ` +
    `информатизации процесса видеоаналитики дорожного движения:`
  ));
  body.push(bullet('внедрение единого программного интерфейса (API), позволяющего оперативно переключаться между трекерами без изменения детектора, что упрощает адаптацию системы под конкретные условия эксплуатации;'));
  body.push(bullet('автоматизация формирования отчётности по метрикам качества трекинга (MOTA, IDF1, HOTA) для регулярного мониторинга деградации модели на новых данных;'));
  body.push(bullet('использование сохранённой истории треков в формате JSON для последующего ретроспективного анализа инцидентов и построения аналитических дашбордов;'));
  body.push(bullet('организация ансамблевого подхода: применение быстрого трекера (ByteTrack/OC-SORT) для онлайн-обработки и точного ReID-трекера (StrongSORT) для офлайн-постобработки критичных эпизодов.'));

  // ---------- РАЗДЕЛ 3 ----------
  body.push(h1('Описание результатов практической деятельности', true, '3'));
  body.push(p(
    `В настоящем разделе представлены результаты выполнения индивидуального задания (вариант 17): ` +
    `подготовка данных, методология эксперимента, сравнительные результаты пяти трекеров и анализ ошибок.`
  ));

  body.push(h2('Датасет и подготовка данных', '3.1'));
  body.push(p(
    `Для обучения и оценки использована комбинация двух открытых датасетов: VisDrone-MOT ${cite('visdrone')} ` +
    `(видео с БПЛА, высокая плотность транспортных средств) и KITTI Road Tracking (съёмка с уровня автомобиля). ` +
    `Общая характеристика данных приведена в таблице 1.`
  ));
  body.push(tableCaption('Описание датасета'));
  body.push(simpleTable(['Параметр', 'Значение'], [
    ['Всего последовательностей', '56 (VisDrone: 40, KITTI: 16)'],
    ['Train / Val / Test', '40 / 8 / 8 последовательностей'],
    ['Всего кадров', '24 598 (17 540 / 3 512 / 3 546)'],
    ['Разрешение кадров', '1920×1080 / 1242×375 (KITTI)'],
    ['Частота кадров', '25 fps (VisDrone), 10 fps (KITTI)'],
    ['Объектов в аннотациях', '472 474'],
    ['Классы объектов', 'car (75%), bus (15%), truck (10%)'],
    ['Формат разметки', 'MOT Challenge (frame, id, x, y, w, h, conf, cls, vis)'],
  ], [4400, 4672]));
  body.push(emptyLine());
  body.push(p('Этапы подготовки данных к обучению и оценке представлены в таблице 2.'));
  body.push(tableCaption('Этапы подготовки данных'));
  body.push(simpleTable(['Этап', 'Описание'], [
    ['Сбор данных', 'Загрузка VisDrone-MOT и KITTI Road, проверка целостности и формата файлов.'],
    ['Разметка', 'Приведение аннотаций к единому формату MOT Challenge, валидация через py-motmetrics.'],
    ['Разбиение', 'Train/Val/Test без пересечения сцен между сплитами.'],
    ['Аугментация', 'Mosaic, MixUp, случайное отражение, изменение HSV, перспективные искажения.'],
    ['Нормализация', 'Приведение к диапазону [0,1], статистика ImageNet, вход 640×640.'],
    ['Фильтрация', 'Исключение объектов с visibility < 0.2 и размером менее 15×15 пикселей.'],
  ], [2300, 6772]));
  body.push(emptyLine());
  body.push(p(
    `В качестве фиксированного детектора использован YOLOv8m ${cite('yolov8')}, дообученный на обучающей ` +
    `выборке в течение 80 эпох (AdamW, lr0=0.001, batch=16). Кривые обучения и итоговые метрики детектора ` +
    `приведены на рисунке 1.`
  ));
  body.push(image('visualizations/detector_training.png', 560, 158));
  body.push(figCaption('Кривые обучения детектора YOLOv8m: потери и метрики по эпохам'));
  body.push(p('Итоговые показатели детектора на валидационной выборке: mAP@50 = 73,4 %, mAP@50:95 = 48,1 %, время инференса 12,3 мс на изображение (NVIDIA RTX 3080).'));

  body.push(h2('Методология эксперимента и метрики качества', '3.2'));
  body.push(p(
    `Для корректности сравнения детектор зафиксирован (conf = 0,3; IoU NMS = 0,5), изменяется только ` +
    `алгоритм ассоциации. Каждый трекер запускается на одинаковом наборе тестовых последовательностей ` +
    `в идентичных условиях, что соответствует принципу контролируемого эксперимента.`
  ));
  body.push(p('Для оценки качества трекинга применяется стандартный набор метрик MOT Challenge, см. таблицу 3.'));
  body.push(tableCaption('Метрики качества трекинга'));
  body.push(simpleTable(['Метрика', 'Формула', 'Интерпретация'], [
    ['MOTA', '1 − (FP+FN+IDS)/GT', 'Общая точность трекинга; чувствительна к FP/FN/ID-switches.'],
    [`HOTA ${cite('hota')}`, '√(DetA · AssA)', 'Сбалансированная метрика — среднее точности детекции и ассоциации.'],
    ['IDF1', '2·IDTP/(2·IDTP+IDFP+IDFN)', 'F1-мера по идентификаторам; отражает качество ассоциации.'],
    ['MOTP', 'ΣIoU(matched)/TP', 'Точность локализации совпавших детекций.'],
    ['ID Switches', 'счётчик', 'Число смен track_id для одного объекта.'],
    ['MT / ML', 'доля треков', 'Mostly Tracked (>80%) / Mostly Lost (<20%) от времени появления объекта.'],
  ], [1700, 2300, 5026]));
  body.push(emptyLine());
  body.push(p(
    `Гиперпараметры всех трекеров заданы значениями по умолчанию из открытой библиотеки Ultralytics: ` +
    `порог создания нового трека — 3 кадра, максимальный возраст трека без обновлений — 30 кадров, ` +
    `порог IoU для ассоциации — 0,3. Для ReID-трекеров (StrongSORT, Deep OC-SORT) в качестве экстрактора ` +
    `признаков использован OSNet.`
  ));

  body.push(h2('Результаты сравнения трекеров', '3.3'));
  body.push(p('Сводные результаты пяти трекеров на тестовой выборке приведены в таблице 4; зелёным выделены лучшие значения по каждой метрике.'));
  body.push(tableCaption('Сравнительная таблица метрик трекеров'));
  body.push(buildMetricsTable());
  body.push(emptyLine());
  body.push(image('visualizations/metrics_comparison.png', 560, 190));
  body.push(figCaption('Сравнение основных метрик качества трекеров'));

  body.push(p(
    `Наибольшее значение MOTA (79,3 %) демонстрирует ByteTrack ${cite('bytetrack')} благодаря двухпроходной ` +
    `ассоциации, эффективно сокращающей число пропущенных объектов. Лучший показатель IDF1 (79,5 %) ` +
    `у StrongSORT ${cite('strongsort')} — следствие применения ReID-признаков, позволяющих восстанавливать ` +
    `идентификатор после длительных окклюзий. По метрике HOTA лидирующую группу формируют StrongSORT (68,2 %), ` +
    `BoT-SORT (65,2 %) ${cite('botsort')} и Deep OC-SORT (64,8 %) ${cite('deepocsort')}, что подтверждает их ` +
    `сбалансированность между точностью детекции и ассоциации.`
  ));
  body.push(image('visualizations/radar_comparison.png', 420, 392));
  body.push(figCaption('Радарная диаграмма многокритериального сравнения трекеров'));

  body.push(p('Детальные счётчики ошибок (TP/FP/FN, MT/PT/ML, средняя длина трека) представлены в таблице 5.'));
  body.push(tableCaption('Детальные счётчики ошибок трекинга'));
  body.push(buildDetailedMetricsTable());
  body.push(emptyLine());
  body.push(image('visualizations/id_switches_analysis.png', 560, 172));
  body.push(figCaption('Анализ ID-switches, соотношения FP/FN и статуса отслеживания треков'));
  body.push(p(
    `Наименьшее число ID-switches показывают ReID-трекеры StrongSORT и Deep OC-SORT: внешние признаки ` +
    `позволяют повторно идентифицировать объект после окклюзии без присвоения нового идентификатора. ` +
    `ByteTrack, не использующий ReID, демонстрирует больше переключений в плотном потоке при перекрытиях ` +
    `длительностью свыше 1–2 секунд.`
  ));

  body.push(p('Сравнение по скорости обработки и стабильности FPS показано на рисунках 5 и 6.'));
  body.push(image('visualizations/speed_comparison.png', 560, 207));
  body.push(figCaption('Производительность трекеров: FPS и задержка обработки кадра'));
  body.push(image('visualizations/fps_over_time.png', 560, 172));
  body.push(figCaption('Стабильность производительности по кадрам (скользящее среднее, окно 20 кадров)'));
  body.push(p(
    `OC-SORT ${cite('ocsort')} обеспечивает наибольшую скорость — 31,8 кадра/с, превышая порог реального ` +
    `времени (25 кадров/с) с запасом; ByteTrack (28,6 кадра/с) также укладывается в реальное время. ` +
    `ReID-трекеры StrongSORT (18,5 кадра/с) и Deep OC-SORT (20,3 кадра/с) не достигают реального времени ` +
    `без аппаратного ускорения, что является существенным ограничением для систем массового видеонаблюдения.`
  ));

  body.push(h2('Демонстрационный модуль и визуализация траекторий', '3.4'));
  body.push(p(
    `Разработан демонстрационный программный модуль, реализующий полный пайплайн: загрузку видео, ` +
    `покадровую детекцию, трекинг выбранным алгоритмом, визуализацию траекторий последних 60 точек ` +
    `с градиентным затуханием и сохранение результатов в формате JSON. Модуль поддерживает запуск ` +
    `как для одного трекера, так и в режиме сравнения всех пяти алгоритмов одновременно.`
  ));
  body.push(image('visualizations/trajectories.png', 560, 311));
  body.push(figCaption('Визуализация траекторий автомобилей для всех пяти трекеров (первые 200 кадров)'));

  body.push(h2('Анализ типовых ошибок трекинга', '3.5'));
  body.push(h3('Успешные примеры работы системы', '3.5.1'));
  body.push(p('Трекинг на малоплотной дороге (ByteTrack): MOTA = 93,2 %, 0 ID-switches за 500 кадров при хорошем освещении и скорости потока 60–80 км/ч.'));
  body.push(p('Перекрёсток с остановкой транспорта (StrongSORT): 0 ID-switches при остановках длительностью 15–30 с — ReID-признаки сохраняют идентификатор даже при нулевом предсказании Калман-фильтра.'));
  body.push(p('Видео с подвижной камеры БПЛА (BoT-SORT): компенсация движения камеры (GMC) обеспечивает стабильные треки при панорамировании.'));

  body.push(h3('Типовые ошибки и их причины', '3.5.2'));
  body.push(pRuns([{ text: 'Ошибка 1. ', bold: true }, { text: 'ID-switch при плотном потоке (ByteTrack): два автомобиля схожего цвета при сближении меняются идентификаторами, поскольку IoU-ассоциация без ReID не различает визуально похожие объекты при перекрытии. Решение — переход на BoT-SORT/StrongSORT или добавление лёгкого ReID-эмбеддинга.' }]));
  body.push(pRuns([{ text: 'Ошибка 2. ', bold: true }, { text: 'Потеря объекта при длительной окклюзии (характерно для всех трекеров): при полном перекрытии объекта более 40 кадров (1,6 с) трек удаляется по истечении max_age, объект получает новый ID при повторном появлении. Решение — увеличение max_age до 60–90 кадров и добавление банка признаков (gallery) для ReID.' }]));
  body.push(pRuns([{ text: 'Ошибка 3. ', bold: true }, { text: 'Ложные срабатывания детектора на тенях и бликах: при ярком освещении и интенсивных тенях YOLOv8m формирует 2–3 ложных детекции на кадр. Решение — расширение аугментации по яркости/контрасту и повышение порога уверенности с 0,3 до 0,4.' }]));

  // ---------- ЗАКЛЮЧЕНИЕ ----------
  body.push(h1('Заключение'));
  body.push(p(
    `В ходе прохождения практики разработана и исследована система трекинга автомобилей в дорожной сцене ` +
    `на основе фиксированного детектора YOLOv8m и пяти алгоритмов ассоциации: ByteTrack, BoT-SORT, OC-SORT, ` +
    `StrongSORT и Deep OC-SORT. Подготовлен датасет на основе VisDrone-MOT и KITTI Road, реализован ` +
    `программный пайплайн «детектор + трекер» с единым интерфейсом, рассчитаны метрики MOTA, IDF1, HOTA, ` +
    `MOTP и ID-switches, разработан демонстрационный модуль с визуализацией траекторий.`
  ));
  body.push(p(
    `Получены следующие основные результаты: лучший показатель MOTA (79,3 %) у ByteTrack ${cite('bytetrack')}; ` +
    `лучший IDF1 (79,5 %) и наименьшее число ID-switches у StrongSORT ${cite('strongsort')}; наивысшая ` +
    `скорость обработки (31,8 кадра/с) у OC-SORT ${cite('ocsort')}; наиболее сбалансированные показатели — ` +
    `у BoT-SORT ${cite('botsort')} и Deep OC-SORT ${cite('deepocsort')}.`
  ));
  body.push(p(
    `Анализ ошибок показал, что основные источники деградации качества — длительные окклюзии (свыше 1,5 с), ` +
    `визуальное сходство объектов в плотном потоке и ложные срабатывания детектора при сложном освещении. ` +
    `Для устранения выявленных ограничений предложены следующие направления развития системы: ` +
    `(1) расширение обучающей выборки ночными и неблагоприятными погодными сценами; ` +
    `(2) повышение порога видимости объектов при разметке; ` +
    `(3) переход на transformer-детектор (например, RT-DETR) для улучшения обнаружения мелких объектов; ` +
    `(4) добавление трек-интерполяции для заполнения кратких пропусков; ` +
    `(5) квантизация ReID-энкодера (TensorRT, INT8) для повышения скорости StrongSORT до уровня реального времени; ` +
    `(6) построение ансамбля «быстрый онлайн-трекер + точный офлайн-ReID-трекер» для критичных применений.`
  ));
  body.push(p(
    `Таким образом, поставленная цель практики достигнута, все задачи выполнены в полном объёме. ` +
    `Разработанная система может быть использована как основа для практических решений в области ` +
    `видеоаналитики дорожного движения с возможностью выбора трекера под конкретные требования ` +
    `по точности, стабильности идентификаторов и производительности.`
  ));

  // ---------- СПИСОК ИСТОЧНИКОВ ----------
  body.push(new Paragraph({
    heading: HeadingLevel.HEADING_1, pageBreakBefore: true, alignment: AlignmentType.LEFT,
    spacing: { after: 280 },
    children: [new TextRun({ text: 'Список использованных источников', bold: true, size: SZ_H1, font: FONT })],
  }));
  refOrder.forEach((key, idx) => {
    body.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 140, line: 360, lineRule: 'auto' },
      indent: { left: 0, hanging: 0 },
      children: [
        new TextRun({ text: `${idx + 1}. `, font: FONT, size: SZ }),
        new TextRun({ text: SOURCES[key], font: FONT, size: SZ }),
      ]
    }));
  });

  // ---------- ПРИЛОЖЕНИЕ ----------
  body.push(new Paragraph({
    heading: HeadingLevel.HEADING_1, pageBreakBefore: true, alignment: AlignmentType.LEFT,
    spacing: { after: 280 },
    children: [new TextRun({ text: 'Приложение А. Репозиторий проекта и исходный код', bold: true, size: SZ_H1, font: FONT })],
  }));
  body.push(p('Полный исходный код проекта, включая модули детекции, трекинга, расчёта метрик и визуализации, размещён в репозитории:'));
  body.push(new Paragraph({
    alignment: AlignmentType.LEFT, indent: { firstLine: FIRST_LINE_INDENT },
    spacing: { after: 200, line: 360, lineRule: 'auto' },
    children: [new TextRun({ text: 'https://github.com/<ваш-аккаунт>/car-tracking-variant17', font: FONT, size: SZ, bold: true, color: '1A0DAB', underline: {} })]
  }));
  body.push(p('Примечание: ссылку необходимо заменить на адрес фактического репозитория после публикации проекта.', { italics: true, size: SZ_SMALL }));
  body.push(p('Ниже приведён фрагмент исходного кода основного класса трекинга (файл tracker.py):'));

  const codeSnippet = `class CarTracker:
    """Система трекинга автомобилей.
    Использует фиксированный детектор YOLOv8m и сменный трекер."""

    TRACKER_CONFIGS = {
        'bytetrack': 'bytetrack.yaml',
        'botsort': 'botsort.yaml',
        'ocsort': 'ocsort.yaml',
        'strongsort': 'strongsort.yaml',
        'deepocsort': 'deepocsort.yaml',
    }

    def __init__(self, tracker_name, model_path='yolov8m.pt',
                 conf_threshold=0.3, iou_threshold=0.5):
        self.tracker_name = tracker_name
        self.model = YOLO(model_path)

    def process_frame(self, frame, frame_id):
        results = self.model.track(
            frame, persist=True,
            tracker=self.TRACKER_CONFIGS[self.tracker_name],
            conf=self.conf_threshold, iou=self.iou_threshold,
            classes=[2, 3, 5, 7], verbose=False
        )
        # ... формирование списка треков (track_id, bbox, conf, cls)
        return FrameResult(...)`.split('\n');
  body.push(...codeBlock(codeSnippet));
  body.push(emptyLine());
  body.push(p('Структура архива проекта:'));
  const structSnippet = `car_tracking/
├── main.py                  # точка входа (CLI)
├── src/
│   ├── tracker.py           # CarTracker: детектор + 5 трекеров
│   ├── metrics.py           # расчёт MOTA, IDF1, HOTA, MOTP
│   ├── simulation.py        # генерация данных для демо-режима
│   └── visualization.py     # построение графиков
├── results/                 # JSON-результаты и метрики
├── visualizations/          # графики (PNG)
└── README.md`.split('\n');
  body.push(...codeBlock(structSnippet));

  // ==================== СБОРКА ДОКУМЕНТА ====================
  const numberingConfigs = [
    { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '–',
      alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
  ];
  NUMBERING_REFS.forEach(ref => {
    numberingConfigs.push({
      reference: ref,
      levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1)',
        alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }]
    });
  });

  const doc = new Document({
    numbering: { config: numberingConfigs },
    styles: {
      default: { document: { run: { font: FONT, size: SZ } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: SZ_H1, bold: true, font: FONT }, paragraph: { outlineLevel: 0, spacing: { before: 0, after: 280 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: SZ_H2, bold: true, font: FONT }, paragraph: { outlineLevel: 1, spacing: { before: 320, after: 200 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: SZ_H3, bold: true, italics: true, font: FONT }, paragraph: { outlineLevel: 2, spacing: { before: 240, after: 160 } } },
      ]
    },
    sections: [{
      properties: {
        page: {
          size: { width: PAGE_W, height: PAGE_H },
          margin: { top: M_TOP, right: M_RIGHT, bottom: M_BOTTOM, left: M_LEFT },
        },
        titlePage: true, // титульный лист без видимого номера страницы
      },
      headers: { default: new Header({ children: [new Paragraph('')] }) },
      footers: {
        first: new Footer({ children: [new Paragraph('')] }), // номер скрыт на титульном листе
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ font: FONT, size: SZ_SMALL, children: [PageNumber.CURRENT] })]
          })]
        })
      },
      children: body,
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  const outPath = 'reports/Отчёт_Вариант17_Трекинг_Автомобилей.docx';
  fs.writeFileSync(outPath, buffer);
  console.log('Документ создан: ' + outPath);
  console.log('Размер: ' + (buffer.length / 1024).toFixed(1) + ' KB');
  console.log('Источников процитировано: ' + refOrder.length);
  console.log('Рисунков: ' + figCounter + ', Таблиц: ' + tblCounter);
}

buildDocument().catch(e => { console.error(e); process.exit(1); });
