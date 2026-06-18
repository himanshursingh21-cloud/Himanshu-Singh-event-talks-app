# BigQuery Release Notes Tracker & Tweet Composer

A sleek, modern web application built using Python Flask, plain HTML5, CSS3, and JavaScript. The application fetches the official Google Cloud BigQuery Release Notes RSS feed, organizes updates into beautiful interactive cards, and provides a custom composer for sharing updates directly to X (formerly Twitter).

## Features

- **Automated RSS Feed Fetching**: Fetches release notes from the official XML feed (`https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`) via Flask, bypassing browser CORS restrictions.
- **In-Memory Caching**: Implements backend caching (30 minutes default) to ensure fast load times, with support for an immediate manual force-refresh.
- **Granular Update Splitting**: Automatically parses daily entries containing multiple updates (e.g. multiple Features, Announcements, and Issues) into individual selectable cards.
- **Interactive Metrics Dashboard**: Instantly count the number of Features, Announcements, and Issues. Clicking on dashboard metrics cards filters the list of release notes.
- **Powerful Search & Filter**: Filter updates by category type, sort by newest/oldest, and perform instant client-side keyword searching.
- **Custom Tweet Composer**:
  - **Auto-Drafting**: Click the Tweet button on any card to create a pre-formatted draft including the date, type, core summary (auto-truncated to 280 characters), and direct link.
  - **Multi-Select Bulk Drafting**: Check multiple cards to automatically generate a chronological bulleted list summary of updates.
  - **Live Preview Mock Card**: A high-fidelity preview box rendering your tweet exactly as it will appear on X (including blue highlights for hashtags and URLs).
  - **Hashtag Quick-Add**: Add popular industry hashtags (#BigQuery, #GoogleCloud, #DataEngineering) with a single click.
  - **Character Limit Counter**: Includes a dynamic color-changing character bar warning you as you approach the 280-character limit and disabling posts if exceeded.

---

## Getting Started

### 1. Prerequisites

Make sure you have Python 3.8+ installed.

### 2. Run the Application

Execute the Flask server using the command line:

```bash
python app.py
```

*The application will launch on local port 5000.*

### 3. Open in Browser

Navigate to the following address:
[http://127.0.0.1:5000/](http://127.0.0.1:5000/)

---

## File Structure

```text
agy-cli-projects/
│
├── app.py                  # Flask backend server & XML parser
├── templates/
│   └── index.html          # Main HTML5 layout
├── static/
│   ├── css/
│   │   └── style.css       # Core layout styling (dark theme, glassmorphism, animations)
│   └── js/
│       └── app.js          # App state logic, XML-to-HTML parser, tweet composition, & UI binds
└── README.md               # Instructions file
```

---

## Design Choices & Aesthetics

- **Dark Slate Color Scheme**: Tailored with cool charcoal bases and deep blues to represent a premium cloud tool.
- **HSL Accent Colors**: Categories are color-coded (Teal for Features, Blue for Announcements, Rose for Issues, Purple for Changed, Orange for Deprecated).
- **Glassmorphic Floating Action Bar**: Select multiple checkboxes to trigger a floating bar sliding smoothly from the screen bottom, offering a seamless bulk-sharing action.
- **Zero Placeholders**: Loaded with official BigQuery live feed documentation.
