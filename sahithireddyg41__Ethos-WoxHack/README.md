# Ethos-WoxHack
How can we trust what we see and hear on the internet when artificial intelligence can make fake content look and sound real?
<div align="center">

# 🛡️ Ethos

### Evidence, not just labels.

AI-powered deepfake detection, liveness verification and media provenance, in one accessible web app.

[Live Demo]([your-demo-link]) · [Demo Video]([your-video-link]) · [Pitch Deck]([your-deck-link])

</div>

---

## 📌 Problem Statement

> How can we trust what we see and hear on the internet when artificial intelligence can make fake content look and sound real?

AI-generated faces, voices and videos are being used for scams, misinformation and impersonation. Voice-clone fraud, fake political videos and non-consensual media spread faster than they can be verified, and ordinary people have no simple way to check whether media is real.

## 💡 Our Solution

Ethos is a media verification platform. It does not just say REAL or FAKE. It shows a **fake-probability percentage**, the **evidence behind it**, and **what it could not verify**.

You can analyse media in two ways:
- **Upload** an image or video, or
- **Go live** with your webcam, where Ethos runs a liveness check to tell a **real live person** from a robot, deepfake or spoof (printed photo or screen replay).

## ✨ Features

| Feature | What it does |
|---|---|
| **Fake Probability Score** | A large on-screen percentage showing how likely the media is fake (and how likely it is authentic), with a confidence level. |
| **Face Analysis View** | Facial landmark mesh, manipulation heatmap and labelled callouts for suspicious regions. |
| **Forensic Visual Analysis** | Error Level Analysis (ELA), noise residual, FFT spectrum and attention heatmaps. |
| **Frequency Domain Analysis** | Detects spectral anomalies left by generative models. |
| **Temporal Analysis** | Checks consistency across 8 sampled frames. |
| **Live Liveness Check** | Webcam challenges (blink, head turn, smile) plus passive anti-spoof checks. |
| **Digital Media Passport** | SHA-256 hash, timestamp and source record for registered originals, with a provenance chain (Origin Verified / Modified / Chain Broken). |
| **Explainable Report** | What was analysed, what was found, what could not be verified. Downloadable as PDF. |
| **Ethos Assistant** | AI chatbot that explains results and gives scam-safety advice. |
| **Compare Mode** | Matches a live webcam capture against your own reference photo. |

## 🧠 How It Works

```
Upload / Webcam → Preprocess → Parallel Analysis → Signal Fusion → Explainable Report
```

1. **Ingest:** file validation, SHA-256 hashing and metadata (EXIF) extraction.
2. **Preprocess:** face detection, landmark mapping, normalisation and frame sampling.
3. **Analyse (in parallel):** ELA, noise residual, FFT, landmark geometry, temporal consistency, liveness checks and an AI vision review.
4. **Fuse:** a weighted ensemble combines all available signals into one calibrated percentage.
5. **Report:** heatmaps, indicators, provenance check and a plain-language explanation.

Two complementary questions are answered:
- **AI detection** asks: *does this media show signs of manipulation?*
- **Hash verification** asks: *has this file changed since it was registered?*

## 🛠️ Tech Stack

- **Frontend:** React, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion, Recharts
- **Computer vision:** MediaPipe Face Landmarker (in-browser), Canvas API, Web Crypto API
- **Backend:** Supabase FireBase (auth, database, storage, edge functions)
- **AI:** vision-capable model via edge function; streaming chatbot


## 🚀 Getting Started

```bash
# 1. Clone the repository
git clone [your-repo-url]
cd ethos

# 2. Install dependencies
npm install

# 3. Add environment variables
cp .env.example .env
# fill in your Supabase URL and anon key

# 4. Run the app
npm run dev
```

> Camera features require HTTPS or `localhost`.

## ⚠️ Limitations

We want to be upfront about what Ethos can and cannot do:
- **No detector is 100% accurate.** False positives and false negatives are possible.
- Detection can degrade on **new generation techniques** not seen before.
- Heavy compression, low resolution and screenshots reduce reliability.
- A registered hash proves a file is unchanged, not that the original was genuine.
- **Results are probabilities, not proof.** Never use a result alone to accuse anyone.

## 🔒 Privacy

- Image analysis runs mainly in your browser.
- Frames are only sent for AI review when you start an analysis.
- Uploads are auto-deleted after 24 hours. Nothing is saved unless you save the case.
- The camera is only used with your explicit consent.

## 🗺️ Roadmap

- [ ] Voice-clone / synthetic speech detection (mel-spectrogram classifier)
- [ ] Full video deepfake analysis
- [ ] Browser extension and mobile app
- [ ] Public API for businesses and newsrooms
- [ ] Multilingual support for Indian languages

## 👥 Team

| Name | Role |
|Sahithi|AI/ML Lead|
|Charani| BackEnd|
|Akhila |FrontEnd |

Built for **WoxHack** at Woxsen University, December 2026.

## 📄 License

Released under the NO LICENSE 

---

<div align="center">

**Ethos: Evidence, not just labels.**

</div>
