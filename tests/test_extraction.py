import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.extraction import extract_indicators  # noqa: E402


def norm(val: str) -> str:
    return val.strip().lower().rstrip("/.,;)")


def main() -> None:
    dataset_path = ROOT / "tests" / "labeled_complaints.json"
    rows = json.loads(dataset_path.read_text(encoding="utf-8"))

    tp = defaultdict(int)
    fp = defaultdict(int)
    fn = defaultdict(int)

    for row in rows:
        cid = row["complaint_id"]
        expected = {(item["type"], norm(item["value"])) for item in row["expected"]}
        predicted_items = extract_indicators(row["text"], complaint_id=cid, use_ollama=False)
        predicted = {(item["type"], norm(item["normalized_value"])) for item in predicted_items}

        for t, v in expected & predicted:
            tp[t] += 1
        for t, v in predicted - expected:
            fp[t] += 1
        for t, v in expected - predicted:
            fn[t] += 1

    types = sorted(set(tp.keys()) | set(fp.keys()) | set(fn.keys()))
    print("\n=== NCRP Extraction Benchmark (50 Labeled Complaints) ===")
    print(f"{'Indicator Type':<22} {'TP':>4} {'FP':>4} {'FN':>4} {'Precision':>10} {'Recall':>10} {'F1':>8}")
    print("-" * 70)
    tot_tp = tot_fp = tot_fn = 0
    for t in types:
        t_tp, t_fp, t_fn = tp[t], fp[t], fn[t]
        tot_tp += t_tp
        tot_fp += t_fp
        tot_fn += t_fn
        prec = t_tp / (t_tp + t_fp) if (t_tp + t_fp) else 0.0
        rec = t_tp / (t_tp + t_fn) if (t_tp + t_fn) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        print(f"{t:<22} {t_tp:>4} {t_fp:>4} {t_fn:>4} {prec:>9.1%} {rec:>9.1%} {f1:>7.1%}")

    print("-" * 70)
    overall_p = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) else 0.0
    overall_r = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) else 0.0
    overall_f1 = (2 * overall_p * overall_r / (overall_p + overall_r)) if (overall_p + overall_r) else 0.0
    print(f"{'OVERALL MICRO':<22} {tot_tp:>4} {tot_fp:>4} {tot_fn:>4} {overall_p:>9.1%} {overall_r:>9.1%} {overall_f1:>7.1%}")
    print()


if __name__ == "__main__":
    main()
