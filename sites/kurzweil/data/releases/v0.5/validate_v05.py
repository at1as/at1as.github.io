"""Validate a standalone v0.5 download using only the Python standard library."""
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODES = ("strict", "reference", "broader")


def load(name):
    return json.loads((ROOT / name).read_text("utf-8"))


manifest = load("MANIFEST.json")
for entry in manifest["files"]:
    data = (ROOT / entry["name"]).read_bytes()
    assert len(data) == entry["bytes"] and hashlib.sha256(data).hexdigest() == entry["sha256"], entry["name"]

release = load("predictions.canonical.v0.5.json")
rows = {r["id"]: r for r in release["records"]}
sources = load(release["source_registry"])["sources"]
source_ids = {s["id"] for s in sources}
mappings = load(release["legacy_map"])["mapping"]
metrics = load(release["metrics_file"])
with (ROOT / "changes.v0.5.csv").open(encoding="utf-8") as f:
    changes = {r["record_id"]: r for r in csv.DictReader(f)}

assert release["schema_version"] == manifest["release"] == "0.5"
assert release["as_of"] == manifest["as_of"] == metrics["as_of"] == "2026-10-15"
assert len(source_ids) == len(sources)
assert len(rows) == len(release["records"]) == release["records_count"] == manifest["canonical_records"] == 81
assert len(mappings) == len({i["legacy_id"] for i in mappings}) == manifest["legacy_ids_reconciled"] == 88
assert not set(manifest["consolidated_from_v03"]).intersection(rows)
assert set(rows) == set(changes)

for item in mappings:
    assert item["canonical_version"] == "0.5" and item["outcome_disposition_complete"]
    assert set(item["canonical_ids"]) <= rows.keys()
    assert not item["conditional_outcome"]["eligible_for_author_accuracy"]
    for linked in item["canonical_outcomes"]:
        a = rows[linked["id"]]["assessment"]
        assert all(linked[x] == a[x] for x in ("verdict", "at_deadline", "at_review"))

rank = {"PENDING": -1, "WRONG": 0, "PARTIAL": 1, "LATE": 2, "CORRECT": 3}
for k, r in rows.items():
    a = r["assessment"]
    assert a["as_of"] == release["as_of"]
    assert all(a[x] == r["interpretations"]["reference"][x] for x in ("verdict", "at_deadline", "at_review"))
    assert a["full_achievement_documented_by_year"] == r["timing"]["documented_by_year"]
    assert all(q["source_id"] in source_ids for q in r["prediction_sources"] + r["evidence"])
    scores = []
    for mode in MODES:
        view = r["interpretations"][mode]
        scores.append(rank[view["verdict"]])
        assert set(view["evidence_source_ids"]) <= {q["source_id"] for q in r["evidence"]}
        assert changes[k]["v05_" + mode] == view["verdict"]
        if view["eligible_for_deadline_metrics"]:
            assert (view["at_deadline"] == "FULFILLED") == (view["verdict"] == "CORRECT")
            assert (view["at_review"] == "FULFILLED") == (view["verdict"] in ("CORRECT", "LATE"))
    assert scores == sorted(scores), k
    if any(changes[k]["v04_" + m] != changes[k]["v05_" + m] for m in MODES):
        old = r["revision_history"][-1]
        assert old["from_version"] == "0.4" and old["previous_assessment"]["verdict"] == changes[k]["v04_reference"]


def check(mode, group, summary):
    verdicts = {k: v["interpretations"][mode]["verdict"] for k, v in group.items()}
    assert list(group) == summary["eligible_ids"]
    counts = Counter(verdicts.values())
    assert all(counts[key] == summary["counts"][key] for key in rank)
    n = len(group)
    assert n == summary["n"]
    for ids, total, rate, accepted in [
        ("on_time_ids", "on_time", "on_time_rate", {"CORRECT"}),
        ("fully_realized_ids", "fully_realized_by_review", "realization_rate", {"CORRECT", "LATE"}),
    ]:
        expected = [k for k, score in verdicts.items() if score in accepted]
        assert expected == summary[ids] and len(expected) == summary[total]
        assert (len(expected) / n if n else None) == summary[rate]


assert Counter(r["assessment"]["verdict"] for r in rows.values()) == metrics["all_record_verdicts"]
for mode in MODES:
    eligible = {k: r for k, r in rows.items() if r["interpretations"][mode]["eligible_for_deadline_metrics"]}
    assert len(eligible) == 64
    assert set(eligible) == set(metrics["views"]["reference"]["eligible_ids"])
    check(mode, eligible, metrics["views"][mode])
    check(mode, eligible, metrics["common_cohort_excluding_deadline_boundary"][mode])
    for category, group in metrics["by_category"].items():
        check(mode, {k: r for k, r in eligible.items() if r["primary_category"] == category}, group[mode])
    assert sum(group[mode]["n"] for group in metrics["by_category"].values()) == len(eligible)
    print(mode, metrics["views"][mode]["counts"])
print("PASS: v0.5 checksums, 81 records, 88 mappings, all three readings and the same 64 due IDs.")
