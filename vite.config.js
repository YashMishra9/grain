import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
const source = "node_modules/@mediapipe/selfie_segmentation";
mkdirSync("public/person", { recursive: true });
for (const file of readdirSync(source)) {
  if (file.startsWith("selfie_segmentation"))
    copyFileSync(source + "/" + file, "public/person/" + file);
}
export default {};
