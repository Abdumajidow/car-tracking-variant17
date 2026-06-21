"""
Модуль оценки метрик трекинга
Метрики: IDF1, MOTA, HOTA, ID-switches, FP, FN, ML, MT
"""

import numpy as np
import pandas as pd
from typing import List, Dict, Tuple, Optional
from dataclasses import dataclass
import json
import logging
from scipy.optimize import linear_sum_assignment

logger = logging.getLogger(__name__)


@dataclass
class TrackingMetrics:
    """Полный набор метрик трекинга"""
    tracker_name: str

    # Основные MOT метрики
    mota: float = 0.0          # Multiple Object Tracking Accuracy
    motp: float = 0.0          # Multiple Object Tracking Precision
    idf1: float = 0.0          # ID F1 Score
    hota: float = 0.0          # Higher Order Tracking Accuracy

    # Счётчики
    tp: int = 0                # True Positives
    fp: int = 0                # False Positives
    fn: int = 0                # False Negatives
    id_switches: int = 0       # ID Switches
    mostly_tracked: int = 0    # MT — отслеж. > 80% времени
    mostly_lost: int = 0       # ML — отслеж. < 20% времени
    partially_tracked: int = 0 # PT

    # Производительность
    avg_fps: float = 0.0
    avg_ms_per_frame: float = 0.0
    total_frames: int = 0
    total_tracks: int = 0
    max_simultaneous_tracks: int = 0

    # Стабильность
    track_fragmentation: float = 0.0
    avg_track_length: float = 0.0

    def to_dict(self) -> Dict:
        return {
            'tracker': self.tracker_name,
            'MOTA (%)': round(self.mota * 100, 2),
            'MOTP': round(self.motp, 4),
            'IDF1 (%)': round(self.idf1 * 100, 2),
            'HOTA (%)': round(self.hota * 100, 2),
            'TP': self.tp,
            'FP': self.fp,
            'FN': self.fn,
            'ID Switches': self.id_switches,
            'MT': self.mostly_tracked,
            'PT': self.partially_tracked,
            'ML': self.mostly_lost,
            'Avg FPS': round(self.avg_fps, 1),
            'Avg ms/frame': round(self.avg_ms_per_frame, 1),
            'Total Tracks': self.total_tracks,
            'Avg Track Length': round(self.avg_track_length, 1),
        }


def compute_iou(box1: List[float], box2: List[float]) -> float:
    """
    Вычисление IoU для двух bounding box'ов.
    Формат: [x1, y1, x2, y2]
    """
    x1 = max(box1[0], box2[0])
    y1 = max(box1[1], box2[1])
    x2 = min(box1[2], box2[2])
    y2 = min(box1[3], box2[3])

    inter_area = max(0, x2 - x1) * max(0, y2 - y1)
    if inter_area == 0:
        return 0.0

    area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
    area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
    union_area = area1 + area2 - inter_area

    return inter_area / union_area if union_area > 0 else 0.0


def match_detections(gt_boxes: List, pred_boxes: List,
                     iou_threshold: float = 0.5) -> Tuple[List, List, List]:
    """
    Сопоставление GT и предсказанных бокс'ов с помощью венгерского алгоритма.
    Возвращает: matched_gt_ids, matched_pred_ids, unmatched_pred_ids
    """
    if not gt_boxes or not pred_boxes:
        return [], [], list(range(len(pred_boxes)))

    iou_matrix = np.zeros((len(gt_boxes), len(pred_boxes)))
    for i, gt in enumerate(gt_boxes):
        for j, pred in enumerate(pred_boxes):
            iou_matrix[i, j] = compute_iou(gt, pred)

    cost_matrix = 1 - iou_matrix
    gt_indices, pred_indices = linear_sum_assignment(cost_matrix)

    matched_gt, matched_pred = [], []
    for gi, pi in zip(gt_indices, pred_indices):
        if iou_matrix[gi, pi] >= iou_threshold:
            matched_gt.append(gi)
            matched_pred.append(pi)

    unmatched_pred = [j for j in range(len(pred_boxes)) if j not in matched_pred]
    return matched_gt, matched_pred, unmatched_pred


def compute_metrics_from_raw(raw_results: List[Dict],
                             gt_data: Optional[List[Dict]] = None,
                             tracker_name: str = "unknown") -> TrackingMetrics:
    """
    Вычисление метрик трекинга из сырых результатов.

    При наличии GT данных вычисляет полные MOT метрики.
    Без GT — только производительностные метрики.
    """
    metrics = TrackingMetrics(tracker_name=tracker_name)
    metrics.total_frames = len(raw_results)

    # --- Производительностные метрики (всегда доступны) ---
    times = [r['total_time_ms'] for r in raw_results if r['total_time_ms'] > 0]
    if times:
        metrics.avg_ms_per_frame = np.mean(times)
        metrics.avg_fps = 1000.0 / metrics.avg_ms_per_frame

    # Статистика по трекам
    all_track_ids = set()
    tracks_per_frame = []
    for frame in raw_results:
        frame_ids = {t['track_id'] for t in frame['tracks']}
        all_track_ids.update(frame_ids)
        tracks_per_frame.append(len(frame_ids))

    metrics.total_tracks = len(all_track_ids)
    metrics.max_simultaneous_tracks = max(tracks_per_frame) if tracks_per_frame else 0

    # Длина треков
    track_lengths = {}
    id_appearances = {}
    prev_ids = set()

    for frame in raw_results:
        curr_ids = {t['track_id'] for t in frame['tracks']}
        for tid in curr_ids:
            track_lengths[tid] = track_lengths.get(tid, 0) + 1
            if tid not in id_appearances:
                id_appearances[tid] = []
            id_appearances[tid].append(frame['frame_id'])

        # ID switches — новые ID, не являющиеся первым появлением
        new_ids = curr_ids - prev_ids
        # Упрощённый подсчёт ID switches (объекты, которые потерялись и появились снова)
        prev_ids = curr_ids

    if track_lengths:
        metrics.avg_track_length = np.mean(list(track_lengths.values()))

        n_frames = len(raw_results)
        mt_threshold = n_frames * 0.8
        ml_threshold = n_frames * 0.2

        for tid, length in track_lengths.items():
            if length >= mt_threshold:
                metrics.mostly_tracked += 1
            elif length <= ml_threshold:
                metrics.mostly_lost += 1
            else:
                metrics.partially_tracked += 1

    # --- Метрики с GT (если есть) ---
    if gt_data is not None:
        metrics = _compute_mot_metrics(metrics, raw_results, gt_data)
    else:
        # Оценка ID switches через gap analysis
        gap_switches = 0
        for tid, appearances in id_appearances.items():
            if len(appearances) > 1:
                gaps = [appearances[i+1] - appearances[i]
                        for i in range(len(appearances)-1)]
                gap_switches += sum(1 for g in gaps if g > 3)
        metrics.id_switches = gap_switches

        # Без GT — приблизительные метрики на основе трекинга
        # (реальные требуют разметки)
        metrics.tp = sum(r['n_tracks'] for r in raw_results)
        metrics.fp = sum(max(0, r['n_detections'] - r['n_tracks'])
                        for r in raw_results)

    return metrics


def _compute_mot_metrics(metrics: TrackingMetrics,
                         pred_data: List[Dict],
                         gt_data: List[Dict]) -> TrackingMetrics:
    """Вычисление MOT метрик при наличии GT"""
    total_tp, total_fp, total_fn = 0, 0, 0
    total_iou_sum = 0.0
    id_switches = 0
    gt_to_pred_map = {}  # Сопоставление GT ID -> Pred ID

    gt_by_frame = {d['frame_id']: d for d in gt_data}

    for pred_frame in pred_data:
        fid = pred_frame['frame_id']
        gt_frame = gt_by_frame.get(fid)

        if gt_frame is None:
            total_fp += len(pred_frame['tracks'])
            continue

        gt_boxes = [t['bbox'] for t in gt_frame.get('tracks', [])]
        pred_boxes = [t['bbox'] for t in pred_frame['tracks']]
        pred_ids = [t['track_id'] for t in pred_frame['tracks']]
        gt_ids = [t['track_id'] for t in gt_frame.get('tracks', [])]

        if not gt_boxes:
            total_fp += len(pred_boxes)
            continue

        matched_gt, matched_pred, unmatched_pred = match_detections(
            gt_boxes, pred_boxes, iou_threshold=0.5
        )

        # TP / FP / FN
        total_tp += len(matched_gt)
        total_fp += len(unmatched_pred)
        total_fn += len(gt_boxes) - len(matched_gt)

        # IoU для MOTP
        for gi, pi in zip(matched_gt, matched_pred):
            iou = compute_iou(gt_boxes[gi], pred_boxes[pi])
            total_iou_sum += iou

            # Проверка ID switch
            gt_id = gt_ids[gi] if gi < len(gt_ids) else None
            pred_id = pred_ids[pi] if pi < len(pred_ids) else None
            if gt_id is not None and pred_id is not None:
                prev_pred = gt_to_pred_map.get(gt_id)
                if prev_pred is not None and prev_pred != pred_id:
                    id_switches += 1
                gt_to_pred_map[gt_id] = pred_id

    metrics.tp = total_tp
    metrics.fp = total_fp
    metrics.fn = total_fn
    metrics.id_switches = id_switches

    # MOTA = 1 - (FP + FN + IDS) / GT_count
    total_gt = total_tp + total_fn
    if total_gt > 0:
        metrics.mota = 1.0 - (total_fp + total_fn + id_switches) / total_gt

    # MOTP = avg IoU over matched pairs
    if total_tp > 0:
        metrics.motp = total_iou_sum / total_tp

    # IDF1 (упрощённое)
    precision = total_tp / (total_tp + total_fp) if (total_tp + total_fp) > 0 else 0
    recall = total_tp / (total_tp + total_fn) if (total_tp + total_fn) > 0 else 0
    if precision + recall > 0:
        metrics.idf1 = 2 * precision * recall / (precision + recall)

    # HOTA (упрощённое — среднее DetA * AssA)
    det_a = total_tp / (total_tp + total_fp + total_fn) if (total_tp + total_fp + total_fn) > 0 else 0
    ass_a = max(0, 1 - id_switches / (total_tp + 1e-6))
    metrics.hota = (det_a * ass_a) ** 0.5

    return metrics


def load_raw_results(path: str) -> List[Dict]:
    """Загрузка сырых результатов из JSON"""
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def build_comparison_table(all_metrics: List[TrackingMetrics]) -> pd.DataFrame:
    """Создание сравнительной таблицы метрик"""
    records = [m.to_dict() for m in all_metrics]
    df = pd.DataFrame(records)
    df = df.set_index('tracker')
    return df
