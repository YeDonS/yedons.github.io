# Jun Lu

[Academic homepage](https://yedons.github.io/)

Edit [content.json](content.json) to update the projects, research interests, manuscripts, experience or education. Commit the change to `main` to publish it at the same address. The [deployment history](https://github.com/YeDonS/yedons.github.io/actions/workflows/pages.yml) shows when the update goes live.

The two homepage previews use the study material directly. The film controls read the English cuts from `drama/continuity-model.mjs`. The advisor controls read Avery’s openings, Morgan’s first replies and the response labels from `advice/dialogue-example-en.json`. Their static HTML and native radio controls work before JavaScript loads. React, GSAP and an adaptation of [React Bits AnimatedContent](https://reactbits.dev/animations/animated-content) animate changes to the selected evidence.

For manuscripts under review, the homepage displays the title, confirmed authors and submission status. Leave the authors field empty until the list is confirmed. Preprints and published papers can include a public URL.

[Faces in Short Drama](https://yedons.github.io/drama/) opens with *Last Bus*. Visitors compare Aya’s original ending with a face edit and a dialogue rewrite. Recordings of the same line use the same audio file, and the rewrite reuses the original still. The face edit changes only the facial region. The fictional viewer interpretations and the bilingual story are in `drama/continuity-model.mjs`. The published stills and four short voice tracks live in `drama/continuity-media/`. The synthesized dialogue uses the Mandarin zf_xiaoxiao and English af_heart voices from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Visitors receive ordinary image and audio files.

The character study keeps first and revised readings for each cut, the chosen details and notes, and the fictional viewers consulted. A share link contains the explicitly shared snapshot in its fragment. Visitors can also download their own JSON. This activity does not collect a population-level audience measure.

[The original face map](https://yedons.github.io/drama/?mode=faces) and [AI Advice and Trust](https://yedons.github.io/advice/) share the residents and relationship map in `lab-ui/`. Seeded rounds and prior face-study links open their original comparisons. The advice study reads existing replay links and stores new shared replays and opt-in results through its study service.

The drama face map compares 156 fictional stills using precomputed InsightFace cosine scores. To reproduce its measurements, run `python tools/prepare-face-study.py PATH_TO_BUFFALO_L`. Keep the versioned dataset and seeded selection stable for existing shared links. The recognition matrix records one pre-advice response per pair in the viewer’s browser. Viewers can download their own judgments for the current set as a CSV.

[After the Talk](https://yedons.github.io/advice/after-the-talk.html) adds a two-person case to the advisor study. In the guided case, its dialogue branches are authored. The model forecasts in `advice/credit-forecasts-v1.json` were generated from the material visible to Avery and the proposed reply. To reproduce them using the pinned local Ollama model, run `node tools/record-credit-forecasts.mjs`. Run `node --test tests/*.test.mjs` to check that the evidence still matches each recorded forecast. Share links contain structured choices. Written predictions stay in the current tab and can be included in a local JSON download.

[Write and compare replies](https://yedons.github.io/advice/after-the-talk.html?mode=live) opens the live dialogue in the same case. The visitor writes two versions of Avery’s opening. Each simulated speaker has their own information and hears only their own branch. The comparison uses the same situation, model and decoding settings for both openings, and identifies the first generated line that differs and the first change in Morgan’s model-labeled response type. [Qwen2.5-3B-Instruct](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct) runs on the visitor’s device. The first live run retrieves about 1.7 GB of weights on WebGPU, or 2.0 GB on CPU. Each browser can reuse its cached files. [Open a recorded comparison](https://yedons.github.io/advice/after-the-talk.html?mode=live&example=1) to review the two actual model transcripts without downloading weights or creating an account.

The live lab keeps drafts and the latest completed comparison in the current tab. Its explicit full-text share link encodes the openings and generated transcript in the URL fragment. The local JSON download includes the model revision and conditions. These generated conversations are demonstrations of possible responses and do not represent observations of human participants.

Both studies support `?lang=en` and `?lang=zh`. The language switch remembers the visitor’s preference and keeps replay state intact. When adding recorded dialogue, put its Simplified Chinese display translation in `advice/recorded-text.mjs` and keep the original in the replay.

To preview the site locally, run `npm ci`, `npm run build` and then `python3 -m http.server --bind 127.0.0.1 --directory dist 8000`. Open `http://127.0.0.1:8000/`. Use `npm test` to run the study checks. The public site is the permitted origin for online sharing and data submission.
