"""
main.py — Точка входа системы трекинга автомобилей
Вариант 17 | БВТ235х

Использование:
  python main.py --video path/to/video.mp4 --tracker bytetrack
  python main.py --video path/to/video.mp4 --compare-all
  python main.py --demo   # симуляция без видеофайла
"""

import argparse
import sys
import os
import json
import time
sys.path.insert(0, 'src')


def run_demo():
    """Запуск в режиме демонстрации (без видеофайла)"""
    from simulation import run_full_simulation, generate_frame_sequence, TRACKER_PROFILES
    from visualization import generate_all_visualizations

    print("=" * 60)
    print("ДЕМОНСТРАЦИОННЫЙ РЕЖИМ (симуляция без видеофайла)")
    print("=" * 60)

    all_metrics = run_full_simulation('results', n_frames=500)

    frames_data = {}
    for i, name in enumerate(TRACKER_PROFILES.keys()):
        frames_data[name] = generate_frame_sequence(name, n_frames=500, seed=i * 100)

    generate_all_visualizations(all_metrics, frames_data, 'visualizations')

    print("\n✅ Демонстрация завершена!")
    print("  Метрики: results/metrics_summary.json")
    print("  Графики: visualizations/")


def run_single(video_path: str, tracker_name: str, output_dir: str = 'results',
               max_frames: int = None):
    """Запуск одного трекера на видеофайле"""
    from tracker import CarTracker

    print(f"\nЗапуск трекера {tracker_name.upper()} на {video_path}")
    tracker = CarTracker(tracker_name=tracker_name)

    output_video = os.path.join(output_dir, f"{tracker_name}_output.mp4")
    os.makedirs(output_dir, exist_ok=True)

    t0 = time.time()
    results = tracker.process_video(
        video_path=video_path,
        output_path=output_video,
        max_frames=max_frames,
        draw_trajectories=True
    )
    elapsed = time.time() - t0

    print(f"\nОбработано кадров: {len(results)}")
    print(f"Общее время: {elapsed:.1f} с")
    avg_fps = 1000 / (sum(r.total_time_ms for r in results) / max(len(results), 1))
    print(f"Средний FPS: {avg_fps:.1f}")
    print(f"Результат: {output_video}")

    # Сохранение в JSON
    json_data = [
        {
            'frame_id': r.frame_id,
            'n_tracks': r.n_tracks,
            'total_time_ms': r.total_time_ms,
            'tracks': [
                {'track_id': t.track_id, 'bbox': list(t.bbox),
                 'confidence': t.confidence, 'class_id': t.class_id}
                for t in r.tracks
            ]
        }
        for r in results
    ]
    json_path = os.path.join(output_dir, f"{tracker_name}_results.json")
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(json_data, f, ensure_ascii=False, indent=2)
    print(f"JSON: {json_path}")


def run_compare(video_path: str, output_dir: str = 'results', max_frames: int = 300):
    """Сравнение всех трекеров на одном видеофайле"""
    from tracker import run_comparison
    from metrics import compute_metrics_from_raw, build_comparison_table
    from visualization import generate_all_visualizations

    print("\nСРАВНЕНИЕ ВСЕХ ТРЕКЕРОВ")
    print("Детектор: YOLOv8m (фиксирован)")
    print("Трекеры: ByteTrack, BoT-SORT, OC-SORT, StrongSORT, Deep OC-SORT")

    all_frame_results = run_comparison(video_path, output_dir, max_frames=max_frames)

    # Расчёт метрик
    all_metrics = {}
    all_frames_data = {}
    for tracker_name, frame_results in all_frame_results.items():
        raw_data = [
            {
                'frame_id': r.frame_id,
                'n_tracks': r.n_tracks,
                'n_detections': r.n_detections,
                'total_time_ms': r.total_time_ms,
                'tracks': [
                    {'track_id': t.track_id, 'bbox': list(t.bbox),
                     'confidence': t.confidence, 'class_id': t.class_id}
                    for t in r.tracks
                ]
            }
            for r in frame_results
        ]
        metrics = compute_metrics_from_raw(raw_data, tracker_name=tracker_name)
        all_metrics[tracker_name] = metrics.to_dict()
        all_frames_data[tracker_name] = raw_data

    # Сравнительная таблица
    table_data = {k: v for k, v in all_metrics.items()}
    print("\n=== ИТОГОВАЯ СРАВНИТЕЛЬНАЯ ТАБЛИЦА ===")
    header = f"{'Трекер':<15} {'MOTA':>8} {'IDF1':>8} {'HOTA':>8} {'FPS':>8} {'IDS':>6}"
    print(header)
    print('-' * len(header))
    for name, m in table_data.items():
        print(f"{name:<15} {m['MOTA (%)']:>7.1f}% {m['IDF1 (%)']:>7.1f}% "
              f"{m['HOTA (%)']:>7.1f}% {m['Avg FPS']:>7.1f} {m['ID Switches']:>6}")

    # Сохранение сводки
    summary_path = os.path.join(output_dir, 'metrics_summary.json')
    with open(summary_path, 'w', encoding='utf-8') as f:
        json.dump(table_data, f, ensure_ascii=False, indent=2)

    # Визуализации
    generate_all_visualizations(all_metrics, all_frames_data, 'visualizations')
    print(f"\nРезультаты сохранены в {output_dir}/")


def main():
    parser = argparse.ArgumentParser(
        description='Система трекинга автомобилей | Вариант 17'
    )
    parser.add_argument('--video', type=str, help='Путь к видеофайлу')
    parser.add_argument('--tracker', type=str, default='bytetrack',
                        choices=['bytetrack', 'botsort', 'ocsort', 'strongsort', 'deepocsort'],
                        help='Алгоритм трекинга')
    parser.add_argument('--compare-all', action='store_true',
                        help='Сравнить все трекеры')
    parser.add_argument('--demo', action='store_true',
                        help='Режим демонстрации (симуляция)')
    parser.add_argument('--max-frames', type=int, default=None,
                        help='Максимальное число кадров')
    parser.add_argument('--output', type=str, default='results',
                        help='Директория для результатов')

    args = parser.parse_args()

    os.makedirs(args.output, exist_ok=True)

    if args.demo:
        run_demo()
    elif args.compare_all and args.video:
        run_compare(args.video, args.output, max_frames=args.max_frames or 300)
    elif args.video:
        run_single(args.video, args.tracker, args.output, args.max_frames)
    else:
        print("Укажите --video <путь> или --demo")
        print("\nПримеры:")
        print("  python main.py --demo")
        print("  python main.py --video traffic.mp4 --tracker bytetrack")
        print("  python main.py --video traffic.mp4 --compare-all --max-frames 500")
        parser.print_help()


if __name__ == '__main__':
    main()
