// Run against a local preview of the site with Playwright and Chromium installed:
// node tools/render_case_previews.cjs http://127.0.0.1:8000/
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.CASE_PREVIEW_PLAYWRIGHT || "playwright");

const root = path.resolve(__dirname, "..");
const base = process.argv[2] || "http://127.0.0.1:8000/";
const previewStyle = `
  body { margin: 0; }
  .share-cover {
    box-sizing: border-box; width: 1200px; height: 628px; padding: 48px 58px 40px;
    display: grid; grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr);
    grid-template-rows: minmax(0, 1fr) auto; align-items: center;
    gap: 24px 48px; border-bottom: 12px solid var(--accent); background: var(--paper);
  }
  .share-cover .contextline { font-size: 20px; line-height: 1.4; margin-bottom: 22px; }
  .share-cover h1 { font-size: 66px; line-height: 1.01; max-width: 13ch; }
  .share-cover .cover { width: 100%; padding: 12px; box-sizing: border-box; }
  .share-cover .picture img { width: 100%; height: auto; max-height: 408px; object-fit: contain; }
  .share-cover .worksheet-excerpt { margin: 0; padding: 29px 32px; }
  .share-cover .worksheet-excerpt figcaption { font-size: 20px; }
  .share-cover .worksheet-excerpt blockquote { font-size: 34px; line-height: 1.25; }
  .share-cover .flashcard { padding: 36px; }
  .share-cover .flashcard-label { font-size: 20px; }
  .share-cover .flashcard-front { font-size: 55px; margin: 24px 0; }
  .share-cover .translation-toggle { display: none; }
  .share-cover .flashcard-answer { visibility: visible !important; font-size: 30px; }
  .share-credit {
    grid-column: 1 / -1; border-top: 1px solid var(--rule); padding-top: 17px;
    color: var(--project-ink); font: italic 600 27px/1.1 var(--serif); letter-spacing: -.04em;
  }
`;

async function render() {
  const output = path.join(root, "assets", "previews");
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CASE_PREVIEW_CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 628 }, deviceScaleFactor: 1 });
    const cases = (await fs.readdir(path.join(root, "work"))).filter(name => name.endsWith(".html"));
    for (const name of cases) {
      const response = await page.goto(new URL("work/" + name, base).href);
      if (!response.ok()) throw new Error(`Could not load ${name} (${response.status()})`);

      await page.evaluate(() => {
        const card = document.createElement("main");
        card.className = "share-cover";
        const title = document.createElement("div");
        title.append(document.querySelector(".contextline").cloneNode(true), document.querySelector("h1").cloneNode(true));

        const source = document.querySelector("[data-share-cover]") || document.querySelector(".cover .picture img, #bin-mask img");
        let evidence = source.cloneNode(true);
        if (evidence instanceof HTMLImageElement) {
          evidence.loading = "eager";
          const picture = document.createElement("div");
          picture.className = "picture";
          picture.append(evidence);
          evidence = document.createElement("figure");
          evidence.className = "cover";
          evidence.append(picture);
        }

        const credit = document.createElement("p");
        credit.className = "share-credit";
        credit.textContent = document.querySelector(".masthead .signature").textContent;
        card.append(title, evidence, credit);
        document.body.replaceChildren(card);
      });
      await page.addStyleTag({ content: previewStyle });
      await page.evaluate(async () => {
        await document.querySelector(".share-cover img")?.decode();
        await document.fonts.ready;
      });
      const dest = path.join(output, path.basename(name, ".html") + ".jpg");
      await page.screenshot({ path: dest, type: "jpeg", quality: 83 });
    }
  } finally {
    await browser.close();
  }
}

render().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
