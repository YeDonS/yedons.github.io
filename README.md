# Jun Lu

[Academic homepage](https://yedons.github.io/)

Edit [content.json](content.json) to update the projects, research interests, manuscripts, experience or education. Commit the change to `main` to publish it at the same address. The [deployment history](https://github.com/YeDonS/yedons.github.io/actions/workflows/pages.yml) shows when the update goes live.

For manuscripts under review, the homepage displays the title, confirmed authors and submission status. Leave the authors field empty until the list is confirmed. Preprints and published papers can include a public URL.

[Faces in Short Drama](https://yedons.github.io/drama/) and [AI Advice and Trust](https://yedons.github.io/advice/) share the residents and relationship map in `lab-ui/`. The advice study reads existing replay links and stores new shared replays and opt-in results through its study service.

The drama face map compares 156 fictional stills using precomputed InsightFace cosine scores. To reproduce its measurements, run `python tools/prepare-face-study.py PATH_TO_BUFFALO_L`. Keep the versioned dataset and seeded selection stable for existing shared links. The recognition matrix records one pre-advice response per pair in the viewer’s browser. Viewers can download their own judgments for the current set as a CSV.

[After the Talk](https://yedons.github.io/advice/after-the-talk.html) adds a two-person case to the advisor study. In the guided case, its dialogue branches are authored. The model forecasts in `advice/credit-forecasts-v1.json` were generated from the material visible to Avery and the proposed reply. To reproduce them using the pinned local Ollama model, run `node tools/record-credit-forecasts.mjs`. Run `node --test tests/*.test.mjs` to check that the evidence still matches each recorded forecast. Share links contain structured choices. Written predictions stay in the current tab and can be included in a local JSON download.

[Write and compare replies](https://yedons.github.io/advice/after-the-talk.html?mode=live) opens the live dialogue in the same case. The visitor writes two versions of Avery’s opening. Each simulated speaker has their own information and hears only their own branch. The comparison uses the same situation, model and decoding settings for both openings, and identifies the first generated line that differs and the first change in Morgan’s model-labeled response type. The selected model runs on the visitor’s device after an initial download. Visitors can also open a recorded example without loading the model.

The live lab keeps drafts and the latest completed comparison in the current tab. Its explicit full-text share link encodes the openings and generated transcript in the URL fragment. The local JSON download includes the model revision and conditions. These generated conversations are demonstrations of possible responses and do not represent observations of human participants.

Both studies support `?lang=en` and `?lang=zh`. The language switch remembers the visitor’s preference and keeps replay state intact. When adding recorded dialogue, put its Simplified Chinese display translation in `advice/recorded-text.mjs` and keep the original in the replay.

To preview the site locally, run `node build.mjs` followed by `python3 -m http.server --bind 127.0.0.1 --directory dist 8000`. Open `http://127.0.0.1:8000/`. The public site is the permitted origin for online sharing and data submission.
