import os
import time
from flask import Flask, jsonify, render_template, request
import requests
import xml.etree.ElementTree as ET

app = Flask(__name__, static_folder='static', template_folder='templates')

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Simple in-memory cache: store data and the timestamp it was fetched
cache = {
    "entries": None,
    "last_fetched": 0
}
CACHE_DURATION_SECS = 1800  # Cache for 30 minutes by default

def fetch_release_notes():
    """
    Fetches release notes from the Google Cloud feed and parses the XML.
    """
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse XML
        root = ET.fromstring(response.content)
        
        # Atom feed namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        parsed_entries = []
        for entry_node in root.findall('atom:entry', ns):
            entry_id = entry_node.find('atom:id', ns)
            title = entry_node.find('atom:title', ns)
            updated = entry_node.find('atom:updated', ns)
            content = entry_node.find('atom:content', ns)
            
            parsed_entries.append({
                "id": entry_id.text if entry_id is not None else "",
                "title": title.text if title is not None else "",
                "updated": updated.text if updated is not None else "",
                "content": content.text if content is not None else ""
            })
            
        return parsed_entries, None
    except requests.exceptions.RequestException as re:
        return None, f"Network error fetching feed: {str(re)}"
    except ET.ParseError as pe:
        return None, f"XML Parsing error: {str(pe)}"
    except Exception as e:
        return None, f"An unexpected error occurred: {str(e)}"

@app.route('/')
def index():
    """
    Renders the main single page application dashboard.
    """
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    """
    API endpoint that returns release notes.
    Supports ?refresh=true query parameter to bypass cache.
    """
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    # Check if we should use cached data
    if not force_refresh and cache["entries"] is not None and (current_time - cache["last_fetched"]) < CACHE_DURATION_SECS:
        return jsonify({
            "success": True,
            "source": "cache",
            "last_fetched": cache["last_fetched"],
            "data": cache["entries"]
        })
        
    # Fetch fresh data
    entries, error = fetch_release_notes()
    
    if error:
        # If fetch fails, fall back to cache if available
        if cache["entries"] is not None:
            return jsonify({
                "success": True,
                "source": "stale-cache-on-error",
                "error": error,
                "last_fetched": cache["last_fetched"],
                "data": cache["entries"]
            })
        return jsonify({
            "success": False,
            "error": error
        }), 500
        
    # Update cache
    cache["entries"] = entries
    cache["last_fetched"] = current_time
    
    return jsonify({
        "success": True,
        "source": "live",
        "last_fetched": cache["last_fetched"],
        "data": entries
    })

if __name__ == '__main__':
    # Start in debug mode for development
    app.run(host='127.0.0.1', port=5000, debug=True)
