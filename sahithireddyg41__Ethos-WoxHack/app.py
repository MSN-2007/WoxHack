
from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename
from PIL import Image, ExifTags
from datetime import datetime
from io import BytesIO
import os
import uuid
import hashlib
import sqlite3

app = Flask(__name__)

# -------------------------------
# BASIC CONFIGURATION
# -------------------------------

UPLOAD_FOLDER = os.path.join(app.root_path, "uploads")
DATABASE = os.path.join(app.root_path, "ethos.db")

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg"}


# -------------------------------
# DATABASE SETUP
# -------------------------------

def get_database():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def create_database():
    connection = get_database()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS originals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT NOT NULL,
            sha256 TEXT NOT NULL UNIQUE,
            registered_at TEXT NOT NULL
        )
    """)

    connection.commit()
    connection.close()


create_database()


# -------------------------------
# FILE VALIDATION
# -------------------------------

def allowed_file(filename):
    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def get_uploaded_image():
    if "image" not in request.files:
        return None, "No image uploaded"

    file = request.files["image"]

    if file.filename == "":
        return None, "Please select an image"

    filename = secure_filename(file.filename)

    if not filename or not allowed_file(filename):
        return None, "Only JPG, JPEG and PNG images are allowed"

    image_bytes = file.read()

    if not image_bytes:
        return None, "The uploaded file is empty"

    try:
        with Image.open(BytesIO(image_bytes)) as image:
            image.verify()
    except Exception:
        return None, "The uploaded file is not a valid image"

    return (filename, image_bytes), None


# -------------------------------
# SHA-256 FINGERPRINT
# -------------------------------

def calculate_hash(file_bytes):
    return hashlib.sha256(file_bytes).hexdigest()


# -------------------------------
# METADATA EXTRACTION
# -------------------------------

def extract_metadata(file_path):

    metadata = {}

    with Image.open(file_path) as image:

        metadata["Format"] = image.format
        metadata["Width"] = image.width
        metadata["Height"] = image.height
        metadata["Color Mode"] = image.mode

        exif_data = image.getexif()

        selected_tags = [
            "Make",
            "Model",
            "DateTime",
            "DateTimeOriginal",
            "Software",
            "Orientation"
        ]

        found_selected_tag = False

        for tag_id, value in exif_data.items():

            tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))

            if tag_name in selected_tags:
                metadata[tag_name] = str(value)
                found_selected_tag = True

        if not exif_data:
            metadata["EXIF Information"] = "No EXIF data found"

        elif not found_selected_tag:
            metadata["EXIF Information"] = (
                "EXIF exists, but no selected details were found"
            )

    return metadata


# -------------------------------
# HOME PAGE
# -------------------------------

@app.route("/")
def home():
    return render_template("index.html")


# -------------------------------
# EXISTING METADATA SCANNER
# -------------------------------

@app.route("/analyze", methods=["POST"])
def analyze():

    uploaded, error = get_uploaded_image()

    if error:
        return jsonify({"error": error}), 400

    original_name, image_bytes = uploaded

    extension = original_name.rsplit(".", 1)[1].lower()
    unique_name = str(uuid.uuid4()) + "." + extension

    save_path = os.path.join(
        app.config["UPLOAD_FOLDER"],
        unique_name
    )

    with open(save_path, "wb") as saved_file:
        saved_file.write(image_bytes)

    try:
        metadata = extract_metadata(save_path)

        file_size = len(image_bytes)

        metadata["File Name"] = original_name
        metadata["File Size"] = f"{file_size:,} bytes"
        metadata["File Size (KB)"] = round(file_size / 1024, 2)

        modified_time = os.path.getmtime(save_path)

        metadata["Uploaded File Timestamp"] = datetime.fromtimestamp(
            modified_time
        ).strftime("%Y-%m-%d %H:%M:%S")

        file_hash = calculate_hash(image_bytes)

        return jsonify({
            "message": "Image metadata extracted successfully!",
            "filename": original_name,
            "status": "Metadata scan completed",
            "metadata": metadata,
            "sha256": file_hash
        })

    except Exception:
        if os.path.exists(save_path):
            os.remove(save_path)

        return jsonify({
            "error": "Unable to analyse this image"
        }), 400


# -------------------------------
# REGISTER AN ORIGINAL IMAGE
# -------------------------------

@app.route("/register-original", methods=["POST"])
def register_original():

    uploaded, error = get_uploaded_image()

    if error:
        return jsonify({"error": error}), 400

    filename, image_bytes = uploaded

    file_hash = calculate_hash(image_bytes)

    connection = get_database()

    try:
        connection.execute("""
            INSERT INTO originals (filename, sha256, registered_at)
            VALUES (?, ?, ?)
        """, (
            filename,
            file_hash,
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))

        connection.commit()

        return jsonify({
            "message": "Original image registered successfully!",
            "filename": filename,
            "sha256": file_hash,
            "status": "Original registered"
        })

    except sqlite3.IntegrityError:
        return jsonify({
            "error": "This exact image is already registered as an original.",
            "sha256": file_hash
        }), 409

    finally:
        connection.close()


# -------------------------------
# COMPARE AN IMAGE WITH ORIGINALS
# -------------------------------

@app.route("/compare-original", methods=["POST"])
def compare_original():

    uploaded, error = get_uploaded_image()

    if error:
        return jsonify({"error": error}), 400

    filename, image_bytes = uploaded

    uploaded_hash = calculate_hash(image_bytes)

    connection = get_database()

    try:
        originals = connection.execute("""
            SELECT filename, sha256, registered_at
            FROM originals
        """).fetchall()

    finally:
        connection.close()

    for original in originals:

        if uploaded_hash == original["sha256"]:

            return jsonify({
                "match": True,
                "message": "Exact match found!",
                "uploaded_filename": filename,
                "original_filename": original["filename"],
                "sha256": uploaded_hash,
                "registered_at": original["registered_at"]
            })

    return jsonify({
        "match": False,
        "message": "No exact match found in registered originals.",
        "uploaded_filename": filename,
        "sha256": uploaded_hash,
        "registered_originals_checked": len(originals)
    })


# -------------------------------
# RUN APPLICATION
# -------------------------------

if __name__ == "__main__":
    app.run(debug=True)
