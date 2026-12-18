
import math
import re
from collections import deque
from datetime import datetime, timezone

import pandas as pd


# ==========================================
# CONFIGURATION
# ==========================================

SEVERITY_SCORES = {
    "Low": 20,
    "Medium": 45,
    "High": 75,
    "Critical": 100
}

EARTH_RADIUS_KM = 6371


# ==========================================
# DATA HELPERS
# ==========================================

def _to_dataframe(reports):
    """Convert reports into a consistent DataFrame."""
    return pd.DataFrame(reports).copy()


def _prepare_coordinates(df):
    """Convert coordinates to numeric values."""
    df = df.copy()

    for column in ["latitude", "longitude"]:
        if column in df.columns:
            df[column] = pd.to_numeric(
                df[column], errors="coerce"
            )

    return df


# ==========================================
# DISTANCE CALCULATION
# ==========================================

def calculate_distance(lat1, lon1, lat2, lon2):
    """Calculate geographical distance in kilometres."""

    lat1, lon1, lat2, lon2 = map(
        math.radians,
        map(float, [lat1, lon1, lat2, lon2])
    )

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    return 2 * EARTH_RADIUS_KM * math.asin(
        min(1, math.sqrt(a))
    )


# ==========================================
# HOTSPOT DETECTION
# ==========================================

def simple_dbscan(points, eps_km=0.8, min_samples=2):
    """Group geographically close reports."""

    labels = [-1] * len(points)
    visited = set()
    cluster_id = 0

    def neighbours(index):
        return [
            j for j, point in enumerate(points)
            if calculate_distance(
                points[index][0],
                points[index][1],
                point[0],
                point[1]
            ) <= eps_km
        ]

    for i in range(len(points)):

        if i in visited:
            continue

        visited.add(i)
        nearby = neighbours(i)

        if len(nearby) < min_samples:
            continue

        labels[i] = cluster_id
        queue = deque(nearby)
        queued = set(nearby)

        while queue:
            j = queue.popleft()

            if j not in visited:
                visited.add(j)
                new_neighbours = neighbours(j)

                if len(new_neighbours) >= min_samples:
                    for neighbour in new_neighbours:
                        if neighbour not in queued:
                            queue.append(neighbour)
                            queued.add(neighbour)

            if labels[j] == -1:
                labels[j] = cluster_id

        cluster_id += 1

    return labels


def detect_hotspots(reports, radius_km=0.8, min_samples=2):
    """Return reports with geographical hotspot information."""

    df = _prepare_coordinates(_to_dataframe(reports))

    if df.empty:
        df["cluster"] = pd.Series(dtype=int)
        df["hotspot"] = pd.Series(dtype=bool)
        return df

    df["cluster"] = -1

    valid = df["latitude"].notna() & df["longitude"].notna()

    if valid.any():
        points = list(zip(
            df.loc[valid, "latitude"],
            df.loc[valid, "longitude"]
        ))

        df.loc[valid, "cluster"] = simple_dbscan(
            points,
            eps_km=radius_km,
            min_samples=min_samples
        )

    df["cluster"] = df["cluster"].astype(int)
    df["hotspot"] = df["cluster"] >= 0

    return df


# ==========================================
# RELATED REPORT IDENTIFICATION
# ==========================================

def _text_similarity(text1, text2):
    """Simple word-overlap similarity."""

    words1 = set(re.findall(
        r"\b[a-z]{3,}\b",
        str(text1).lower()
    ))

    words2 = set(re.findall(
        r"\b[a-z]{3,}\b",
        str(text2).lower()
    ))

    if not words1 or not words2:
        return 0

    return len(words1 & words2) / len(words1 | words2)


def find_related_reports(
    reports,
    report_id,
    radius_km=1.0
):
    """
    Find reports potentially related to a selected report.

    Uses geographical proximity, category and description.
    Results are potential matches, not confirmed incidents.
    """

    df = _prepare_coordinates(_to_dataframe(reports))

    if df.empty or "id" not in df.columns:
        return []

    selected_rows = df[df["id"] == report_id]

    if selected_rows.empty:
        return []

    selected = selected_rows.iloc[0]
    results = []

    if pd.isna(selected["latitude"]) or pd.isna(
        selected["longitude"]
    ):
        return []

    for _, report in df.iterrows():

        if report["id"] == report_id:
            continue

        if pd.isna(report["latitude"]) or pd.isna(
            report["longitude"]
        ):
            continue

        distance = calculate_distance(
            selected["latitude"],
            selected["longitude"],
            report["latitude"],
            report["longitude"]
        )

        category_match = (
            str(selected.get("category", "")).lower()
            == str(report.get("category", "")).lower()
        )

        similarity = _text_similarity(
            selected.get("description", ""),
            report.get("description", "")
        )

        if distance <= radius_km and (
            category_match or similarity >= 0.15
        ):

            reasons = []

            if category_match:
                reasons.append("Same category")

            if similarity >= 0.15:
                reasons.append("Similar description")

            results.append({
                "report_id": report["id"],
                "distance_km": round(distance, 3),
                "category": report.get("category"),
                "description_similarity": round(
                    similarity, 2
                ),
                "same_category": category_match,
                "reason": ", ".join(reasons),
                "duplicate_image": (
                    bool(
                        selected.get("image_hash")
                        and report.get("image_hash")
                        and selected.get("image_hash")
                        == report.get("image_hash")
                    )
                )
            })

    return sorted(
        results,
        key=lambda item: item["distance_km"]
    )


# ==========================================
# RECURRENCE DETECTION
# ==========================================

def detect_recurrence(
    reports,
    radius_km=0.8,
    min_occurrences=2
):
    """
    Identify locations with reports on multiple dates.

    Returns report records with recurrence information.
    """

    df = detect_hotspots(
        reports,
        radius_km=radius_km,
        min_samples=min_occurrences
    )

    if df.empty:
        df["recurrence_count"] = pd.Series(dtype=int)
        df["recurring"] = pd.Series(dtype=bool)
        return df

    df["created_at_parsed"] = pd.to_datetime(
        df["created_at"],
        errors="coerce",
        utc=True
    )

    df["recurrence_count"] = 1

    clustered = df[df["cluster"] >= 0]

    for cluster_id, group in clustered.groupby("cluster"):

        distinct_dates = group[
            "created_at_parsed"
        ].dt.date.nunique()

        df.loc[
            df["cluster"] == cluster_id,
            "recurrence_count"
        ] = distinct_dates

    df["recurring"] = (
        (df["cluster"] >= 0)
        & (df["recurrence_count"] >= min_occurrences)
    )

    return df.drop(columns=["created_at_parsed"])


# ==========================================
# PRIORITY SCORING
# ==========================================

def calculate_priority_score(
    severity_score,
    frequency_score,
    recency_score
):
    """Calculate a prototype priority score out of 100."""

    score = (
        0.40 * severity_score
        + 0.30 * frequency_score
        + 0.30 * recency_score
    )

    return round(
        min(100, max(0, score)),
        2
    )


# ==========================================
# CONFIDENCE SCORING
# ==========================================

def calculate_confidence(
    related_count,
    verified_count=0
):
    """
    Estimate corroboration strength.

    This is a prototype indicator, not a statistical
    probability that an environmental incident is real.
    """

    independent_support = max(
        0,
        related_count - 1
    )

    score = (
        min(70, independent_support * 20)
        + min(30, verified_count * 10)
    )

    return min(100, score)



def _get_independent_support(group, current_id):
    """Count independent supporting reports."""

    support = group[
        group["id"] != current_id
    ].copy()

    if support.empty:
        return 0, 0

    # Only remove duplicates when an actual image hash exists.
    # Reports without images must remain independent records.
    if "image_hash" in support.columns:
        has_hash = (
            support["image_hash"].notna()
            & (support["image_hash"].astype(str).str.strip() != "")
        )

        with_hash = support[has_hash].drop_duplicates(
            subset=["image_hash"],
            keep="first"
        )

        without_hash = support[~has_hash]

        support = pd.concat(
            [with_hash, without_hash]
        )

    # Count only distinct known reporters.
    if "reporter_id" in support.columns:
        known = support[
            support["reporter_id"].notna()
            & (support["reporter_id"].astype(str).str.strip() != "")
        ]

        unknown = support[
            support["reporter_id"].isna()
            | (support["reporter_id"].astype(str).str.strip() == "")
        ]

        known = known.drop_duplicates(
            subset=["reporter_id"]
        )

        support = pd.concat([known, unknown])

    verified_count = 0

    if "verification_status" in support.columns:
        verified_count = int(
            support["verification_status"]
            .astype(str)
            .str.lower()
            .isin(["verified", "reviewed"])
            .sum()
        )

    return len(support), verified_count



# ==========================================
# ENVIRONMENTAL RECOMMENDATIONS
# ==========================================

def generate_recommendations(report):
    """Generate an investigation recommendation."""

    priority = float(report.get("priority", 0))
    severity = str(report.get("severity", "Low"))
    confidence = float(report.get("confidence", 0))
    recurring = bool(report.get("recurring", False))
    hotspot = bool(report.get("hotspot", False))
    verification = str(
        report.get("verification_status", "Pending Review")
    )

    if severity == "Critical" or priority >= 80:
        return (
            "High-priority investigation: review evidence "
            "and arrange prompt field assessment."
        )

    if recurring:
        return (
            "Recurring issue: investigate the location "
            "to identify possible persistent causes."
        )

    if hotspot:
        return (
            "Potential hotspot: examine nearby reports "
            "and consider a coordinated field inspection."
        )

    if verification not in ["Verified", "Reviewed"]:
        return (
            "Evidence review recommended: verify the "
            "location, description and supporting evidence."
        )

    if confidence >= 60:
        return (
            "Multiple reports provide supporting evidence. "
            "Prioritise further investigation."
        )

    return (
        "Gather additional independent reports and "
        "monitor this location for emerging patterns."
    )


# ==========================================
# COMPLETE REPORT ANALYSIS
# ==========================================

def analyse(reports):
    """
    Complete environmental intelligence analysis.

    Includes:
    - Hotspot detection
    - Related report counts
    - Priority scoring
    - Confidence indicators
    - Recurrence detection
    - Environmental recommendations
    """

    df = _prepare_coordinates(_to_dataframe(reports))

    if df.empty:
        return df

    required_columns = [
        "id",
        "latitude",
        "longitude",
        "severity",
        "created_at"
    ]

    for column in required_columns:
        if column not in df.columns:
            raise ValueError(
                f"Missing required report column: {column}"
            )

    df = detect_hotspots(df)

    # Related report counts
    cluster_counts = df[
        df["cluster"] >= 0
    ]["cluster"].value_counts()

    df["related_count"] = (
        df["cluster"]
        .map(cluster_counts)
        .fillna(1)
        .astype(int)
    )

    # Severity
    df["severity_score"] = (
        df["severity"]
        .map(SEVERITY_SCORES)
        .fillna(20)
    )

    # Frequency
    max_frequency = max(
        1,
        int(df["related_count"].max())
    )

    df["frequency_score"] = (
        df["related_count"] / max_frequency
    ) * 100

    # Recency
    now = datetime.now(timezone.utc)

    dates = pd.to_datetime(
        df["created_at"],
        errors="coerce",
        utc=True
    )

    age_days = (
        now - dates
    ).dt.total_seconds() / 86400

    age_days = age_days.fillna(30).clip(lower=0)

    df["recency_score"] = (
        100 * (-age_days / 30).apply(math.exp)
    )

    # Priority
    df["priority"] = df.apply(
        lambda row: calculate_priority_score(
            row["severity_score"],
            row["frequency_score"],
            row["recency_score"]
        ),
        axis=1
    )

    # Recurrence
    recurrence = detect_recurrence(df)

    df["recurrence_count"] = (
        recurrence["recurrence_count"].values
    )

    df["recurring"] = (
        recurrence["recurring"].values
    )

    # Confidence
    confidence_scores = []

    for _, report in df.iterrows():

        if report["cluster"] >= 0:
            group = df[
                df["cluster"] == report["cluster"]
            ]
        else:
            group = df[
                df["id"] == report["id"]
            ]

        support_count, verified_count = (
            _get_independent_support(
                group,
                report["id"]
            )
        )

        confidence_scores.append(
            calculate_confidence(
                support_count + 1,
                verified_count
            )
        )

    df["confidence"] = confidence_scores

    # Recommendations
    df["recommendation"] = df.apply(
        generate_recommendations,
        axis=1
    )

    return df


# ==========================================
# SILENT-ZONE DETECTION
# ==========================================

def detect_silent_zones(
    reports,
    bounds=(17.30, 17.50, 78.30, 78.60),
    grid_size=0.02
):
    """
    Identify geographical cells with low reporting activity.

    Zero or one report indicates a potential monitoring gap.
    It does not establish environmental conditions.
    """

    min_lat, max_lat, min_lon, max_lon = bounds

    if grid_size <= 0:
        raise ValueError("grid_size must be positive")

    if min_lat >= max_lat or min_lon >= max_lon:
        raise ValueError("Invalid geographical bounds")

    df = _prepare_coordinates(_to_dataframe(reports))

    if not df.empty:
        df = df.dropna(
            subset=["latitude", "longitude"]
        )

    cells = []

    lat = min_lat

    while lat < max_lat:

        lon = min_lon

        while lon < max_lon:

            north = min(
                lat + grid_size,
                max_lat
            )

            east = min(
                lon + grid_size,
                max_lon
            )

            count = 0

            if not df.empty:
                count = int(
                    (
                        (df["latitude"] >= lat)
                        & (df["latitude"] < north)
                        & (df["longitude"] >= lon)
                        & (df["longitude"] < east)
                    ).sum()
                )

            if count <= 1:
                cells.append({
                    "south": lat,
                    "north": north,
                    "west": lon,
                    "east": east,
                    "report_count": count
                })

            lon += grid_size

        lat += grid_size

    return pd.DataFrame(cells)
