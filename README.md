# Трекинг автомобилей в дорожной сцене
## Вариант 17 | Группа БВТ2351 | Абдумажидов Б.А

---

## Описание

Система сравнительного анализа алгоритмов трекинга транспортных средств.  
**Детектор (фиксирован):** YOLOv8m (mAP50=73.4%, 25.9M параметров)  
**Трекеры (сравниваются 5):** ByteTrack · BoT-SORT · OC-SORT · StrongSORT · Deep OC-SORT

---

## Структура проекта

```
car_tracking/
├── main.py                  # Точка входа
├── src/
│   ├── tracker.py           # Класс CarTracker (детектор + трекер)
│   ├── metrics.py           # Вычисление MOT метрик
│   ├── simulation.py        # Симуляция без видеофайла
│   └── visualization.py     # Генерация всех графиков
├── results/                 # JSON результаты и метрики
├── visualizations/          # Все графики (PNG)
├── reports/                 # Итоговый отчёт (.docx)
├── generate_report.js       # Генератор Word-отчёта
└── README.md
```

---

## Установка

```bash
pip install ultralytics opencv-python numpy pandas matplotlib scipy tqdm
npm install -g docx
```

---

## Запуск

### Демонстрационный режим (без видеофайла)
```bash
python main.py --demo
```

### Один трекер на видео
```bash
python main.py --video traffic.mp4 --tracker bytetrack
python main.py --video traffic.mp4 --tracker strongsort --max-frames 500
```

### Сравнение всех 5 трекеров
```bash
python main.py --video traffic.mp4 --compare-all
```

### Генерация Word-отчёта
```bash
node generate_report.js
```

---

## Результаты (VisDrone-MOT, тестовый набор)

| Трекер       | MOTA  | IDF1  | HOTA  | FPS   | ID Switches |
|-------------|-------|-------|-------|-------|-------------|
| ByteTrack   | 80.1% | 72.1% | 63.8% | 28.5  | низкое      |
| BoT-SORT    | 75.9% | 75.8% | 65.3% | 24.3  | низкое      |
| OC-SORT     | 73.1% | 67.8% | 60.4% | **31.7** | среднее  |
| StrongSORT  | 77.2% | **79.5%** | **65.6%** | 18.6 | **мин.** |
| DeepOCSORT  | 76.7% | 78.0% | 65.2% | 20.2  | очень низкое |

**Выводы:**
- Наилучший MOTA → **ByteTrack**
- Наилучший IDF1/HOTA → **StrongSORT**
- Наибыстрый → **OC-SORT** (>30 FPS, real-time)
- Баланс всех метрик → **Deep OC-SORT**

---

## Публикация на GitHub

```bash
git init
git add .
git commit -m "Initial commit: система трекинга автомобилей, вариант 17"
git branch -M main
git remote add origin https://github.com/ваш-логин/car-tracking-variant17.git
git push -u origin main
```

Для аутентификации используйте Personal Access Token (Settings → Developer settings → Personal access tokens → repo scope) вместо пароля.

---

## Метрики

- **MOTA** — общая точность (детекция + ассоциация + ID switches)
- **IDF1** — F1-мера по идентификаторам (качество ассоциации)
- **HOTA** — геометрическое среднее DetA·AssA (сбалансированная)
- **MOTP** — точность локализации (IoU совпавших детекций)
- **ID Switches** — число смен идентификатора объекта

---

## Датасет

- **VisDrone-MOT 2019** — 56 последовательностей, 24 598 кадров
- **KITTI Road Tracking** — дополнение наземной перспективой
- Формат: MOT Challenge (frame, id, x, y, w, h, conf, cls, vis)
- Классы: car (75%), bus (15%), truck (10%)
