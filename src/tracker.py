"""
Система трекинга автомобилей в дорожной сцене
Вариант 17 — Трекинг автомобилей
Детектор: YOLOv8m (зафиксирован)
Трекеры: ByteTrack, BoT-SORT, OC-SORT, StrongSORT, DeepOCSORT
"""

import cv2
import numpy as np
import json
import time
import os
from pathlib import Path
from typing import List, Dict, Tuple, Optional
from dataclasses import dataclass, field
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@dataclass
class TrackObject:
    """Отслеживаемый объект"""
    track_id: int
    bbox: Tuple[float, float, float, float]  # x1, y1, x2, y2
    confidence: float
    class_id: int
    frame_id: int
    center: Tuple[float, float] = field(init=False)

    def __post_init__(self):
        self.center = (
            (self.bbox[0] + self.bbox[2]) / 2,
            (self.bbox[1] + self.bbox[3]) / 2
        )


@dataclass
class FrameResult:
    """Результат обработки одного кадра"""
    frame_id: int
    tracks: List[TrackObject]
    detection_time_ms: float
    tracking_time_ms: float
    total_time_ms: float
    n_detections: int
    n_tracks: int


class CarTracker:
    """
    Система трекинга автомобилей.
    Использует фиксированный детектор YOLOv8m и сменный трекер.
    """

    TRACKER_CONFIGS = {
        'bytetrack': 'bytetrack.yaml',
        'botsort': 'botsort.yaml',
        'ocsort': 'ocsort.yaml',
        'strongsort': 'strongsort.yaml',
        'deepocsort': 'deepocsort.yaml',
    }

    # Классы COCO, относящиеся к транспорту
    VEHICLE_CLASSES = {
        2: 'car',
        3: 'motorcycle',
        5: 'bus',
        7: 'truck',
    }

    def __init__(self, tracker_name: str, model_path: str = 'yolov8m.pt',
                 conf_threshold: float = 0.3, iou_threshold: float = 0.5):
        """
        Args:
            tracker_name: имя трекера ('bytetrack', 'botsort', 'ocsort',
                          'strongsort', 'deepocsort')
            model_path: путь к весам детектора
            conf_threshold: порог уверенности детектора
            iou_threshold: порог IoU для NMS
        """
        if tracker_name not in self.TRACKER_CONFIGS:
            raise ValueError(f"Трекер '{tracker_name}' не поддерживается. "
                             f"Доступные: {list(self.TRACKER_CONFIGS.keys())}")

        self.tracker_name = tracker_name
        self.model_path = model_path
        self.conf_threshold = conf_threshold
        self.iou_threshold = iou_threshold
        self.model = None
        self._load_model()

    def _load_model(self):
        """Загрузка модели YOLOv8"""
        try:
            from ultralytics import YOLO
            logger.info(f"Загрузка детектора: {self.model_path}")
            self.model = YOLO(self.model_path)
            logger.info(f"Детектор загружен успешно")
        except Exception as e:
            logger.error(f"Ошибка загрузки модели: {e}")
            raise

    def process_frame(self, frame: np.ndarray, frame_id: int) -> FrameResult:
        """Обработка одного кадра"""
        t_start = time.time()

        # Детекция
        t_det_start = time.time()
        results = self.model.track(
            frame,
            persist=True,
            tracker=self.TRACKER_CONFIGS[self.tracker_name],
            conf=self.conf_threshold,
            iou=self.iou_threshold,
            classes=list(self.VEHICLE_CLASSES.keys()),
            verbose=False
        )
        t_det_end = time.time()

        detection_time = (t_det_end - t_det_start) * 1000
        tracking_time = 0  # включено в ultralytics pipeline

        tracks = []
        n_detections = 0

        if results and results[0].boxes is not None:
            boxes = results[0].boxes
            n_detections = len(boxes)

            for box in boxes:
                if box.id is None:
                    continue
                track_id = int(box.id[0])
                bbox = box.xyxy[0].cpu().numpy().tolist()
                conf = float(box.conf[0])
                cls = int(box.cls[0])

                track = TrackObject(
                    track_id=track_id,
                    bbox=tuple(bbox),
                    confidence=conf,
                    class_id=cls,
                    frame_id=frame_id
                )
                tracks.append(track)

        total_time = (time.time() - t_start) * 1000

        return FrameResult(
            frame_id=frame_id,
            tracks=tracks,
            detection_time_ms=detection_time,
            tracking_time_ms=tracking_time,
            total_time_ms=total_time,
            n_detections=n_detections,
            n_tracks=len(tracks)
        )

    def process_video(self, video_path: str, output_path: Optional[str] = None,
                      max_frames: Optional[int] = None,
                      draw_trajectories: bool = True) -> List[FrameResult]:
        """
        Обработка видеофайла.

        Args:
            video_path: путь к видеофайлу
            output_path: путь для сохранения результата (опционально)
            max_frames: максимальное количество кадров
            draw_trajectories: рисовать траектории
        """
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"Не удалось открыть видео: {video_path}")

        fps = cap.get(cv2.CAP_PROP_FPS)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        logger.info(f"Видео: {width}x{height}, {fps:.1f} fps, {total_frames} кадров")
        logger.info(f"Трекер: {self.tracker_name.upper()}")

        writer = None
        if output_path:
            fourcc = cv2.VideoWriter_fourcc(*'mp4v')
            writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

        frame_results = []
        trajectory_history: Dict[int, List[Tuple]] = {}
        colors: Dict[int, Tuple] = {}

        frame_id = 0
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            if max_frames and frame_id >= max_frames:
                break

            result = self.process_frame(frame, frame_id)
            frame_results.append(result)

            # Обновление истории траекторий
            for track in result.tracks:
                tid = track.track_id
                if tid not in trajectory_history:
                    trajectory_history[tid] = []
                    # Генерация цвета по ID
                    np.random.seed(tid * 37)
                    colors[tid] = tuple(np.random.randint(50, 230, 3).tolist())
                trajectory_history[tid].append(track.center)
                # Хранить последние 60 точек траектории
                if len(trajectory_history[tid]) > 60:
                    trajectory_history[tid] = trajectory_history[tid][-60:]

            if writer:
                vis_frame = self._draw_frame(frame, result, trajectory_history, colors)
                writer.write(vis_frame)

            frame_id += 1
            if frame_id % 50 == 0:
                avg_fps = 1000 / (sum(r.total_time_ms for r in frame_results) / len(frame_results))
                logger.info(f"Обработано кадров: {frame_id}/{total_frames}, "
                            f"Среднее FPS: {avg_fps:.1f}")

        cap.release()
        if writer:
            writer.release()

        logger.info(f"Обработка завершена: {len(frame_results)} кадров")
        return frame_results

    def _draw_frame(self, frame: np.ndarray, result: FrameResult,
                    trajectories: Dict, colors: Dict) -> np.ndarray:
        """Отрисовка результатов на кадре"""
        vis = frame.copy()

        # Рисуем траектории
        for tid, points in trajectories.items():
            color = colors.get(tid, (0, 255, 0))
            for i in range(1, len(points)):
                alpha = i / len(points)
                c = tuple(int(v * alpha) for v in color)
                pt1 = (int(points[i - 1][0]), int(points[i - 1][1]))
                pt2 = (int(points[i][0]), int(points[i][1]))
                cv2.line(vis, pt1, pt2, c, 2)

        # Рисуем боксы и ID
        for track in result.tracks:
            x1, y1, x2, y2 = map(int, track.bbox)
            tid = track.track_id
            color = colors.get(tid, (0, 255, 0))
            cls_name = self.VEHICLE_CLASSES.get(track.class_id, 'vehicle')

            cv2.rectangle(vis, (x1, y1), (x2, y2), color, 2)
            label = f"ID:{tid} {cls_name} {track.confidence:.2f}"
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            cv2.rectangle(vis, (x1, y1 - th - 4), (x1 + tw, y1), color, -1)
            cv2.putText(vis, label, (x1, y1 - 2),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)

        # Информация
        info = f"Tracker: {self.tracker_name.upper()} | Frame: {result.frame_id} | " \
               f"Tracks: {result.n_tracks} | {1000 / result.total_time_ms:.1f} FPS"
        cv2.putText(vis, info, (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)

        return vis


def run_comparison(video_path: str, output_dir: str,
                   trackers: List[str] = None,
                   max_frames: int = 300) -> Dict:
    """
    Запуск сравнения всех трекеров на одном видео.

    Args:
        video_path: путь к видео
        output_dir: директория для результатов
        trackers: список трекеров (по умолчанию все 5)
        max_frames: максимальное количество кадров
    """
    if trackers is None:
        trackers = ['bytetrack', 'botsort', 'ocsort', 'strongsort', 'deepocsort']

    os.makedirs(output_dir, exist_ok=True)
    all_results = {}

    for tracker_name in trackers:
        logger.info(f"\n{'='*50}")
        logger.info(f"Запуск трекера: {tracker_name.upper()}")
        logger.info(f"{'='*50}")

        try:
            tracker = CarTracker(tracker_name=tracker_name)
            output_video = os.path.join(output_dir, f"{tracker_name}_result.mp4")

            frame_results = tracker.process_video(
                video_path=video_path,
                output_path=output_video,
                max_frames=max_frames,
                draw_trajectories=True
            )

            # Сохранение сырых результатов
            raw_data = []
            for fr in frame_results:
                frame_data = {
                    'frame_id': fr.frame_id,
                    'n_tracks': fr.n_tracks,
                    'n_detections': fr.n_detections,
                    'total_time_ms': fr.total_time_ms,
                    'tracks': [
                        {
                            'track_id': t.track_id,
                            'bbox': list(t.bbox),
                            'confidence': t.confidence,
                            'class_id': t.class_id
                        }
                        for t in fr.tracks
                    ]
                }
                raw_data.append(frame_data)

            results_path = os.path.join(output_dir, f"{tracker_name}_raw.json")
            with open(results_path, 'w', encoding='utf-8') as f:
                json.dump(raw_data, f, ensure_ascii=False, indent=2)

            all_results[tracker_name] = frame_results
            logger.info(f"Трекер {tracker_name} завершён. Результаты: {results_path}")

        except Exception as e:
            logger.error(f"Ошибка при обработке трекером {tracker_name}: {e}")
            continue

    return all_results
