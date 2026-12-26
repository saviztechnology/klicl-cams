import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logoPath = path.join(__dirname, "../public/klicl-logo.png");
const backupPath = path.join(__dirname, "../public/klicl-logo-original.png");

async function changeLogoColor() {
  try {
    if (!fs.existsSync(logoPath)) {
      throw new Error("Logo haijapatikana kwenye public/klicl-logo.png");
    }

    if (!fs.existsSync(backupPath)) {
      fs.copyFileSync(logoPath, backupPath);
    }

    const { data, info } = await sharp(logoPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const coffeeBrown = { r: 111, g: 78, b: 55 };

    for (let i = 0; i < data.length; i += info.channels) {
      const alpha = data[i + 3];

      if (alpha > 0) {
        data[i] = coffeeBrown.r;
        data[i + 1] = coffeeBrown.g;
        data[i + 2] = coffeeBrown.b;
      }
    }

    await sharp(data, {
      raw: {
        width: info.width,
        height: info.height,
        channels: info.channels,
      },
    })
      .png()
      .toFile(logoPath + ".tmp.png");

    fs.renameSync(logoPath + ".tmp.png", logoPath);

    console.log("SUCCESS: Logo yote sasa ni Coffee Brown (#6F4E37).");
    console.log("Original logo imehifadhiwa kama public/klicl-logo-original.png");
  } catch (error) {
    console.error("ERROR:", error.message);
  }
}

changeLogoColor();
