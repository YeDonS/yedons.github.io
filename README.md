# Jun Lu

[Academic homepage](https://yedons.github.io/)

Edit [content.json](content.json) to update the projects, research interests, manuscripts, experience or education. Commit the change to `main` to publish it at the same address. The [deployment history](https://github.com/YeDonS/yedons.github.io/actions/workflows/pages.yml) shows when the update goes live.

For manuscripts under review, the homepage displays the title, confirmed authors and submission status. Leave the authors field empty until the list is confirmed. Preprints and published papers can include a public URL.

[Faces in Short Drama](https://yedons.github.io/drama/) and [AI Advice and Trust](https://yedons.github.io/advice/) share the residents and relationship map in `lab-ui/`. The advice study reads existing replay links and stores new shared replays and opt-in results through its study service.

The drama face map compares 156 fictional stills using precomputed InsightFace cosine scores. To reproduce its measurements, run `python tools/prepare-face-study.py PATH_TO_BUFFALO_L`. Keep the versioned dataset and seeded selection stable for existing shared links. The recognition matrix records one pre-advice response per pair in the viewer’s browser. Viewers can download their own judgments for the current set as a CSV.

Both studies support `?lang=en` and `?lang=zh`. The language switch remembers the visitor’s preference and keeps replay state intact. When adding recorded dialogue, put its Simplified Chinese display translation in `advice/recorded-text.mjs` and keep the original in the replay.

To preview the site locally, run `node build.mjs` followed by `python3 -m http.server --bind 127.0.0.1 --directory dist 8000`. Open `http://127.0.0.1:8000/`. The public site is the permitted origin for online sharing and data submission.
