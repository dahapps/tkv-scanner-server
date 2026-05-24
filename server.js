const express = require("express");
const app = express();
app.use(express.json({ limit: "10mb" }));

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const APP_SECRET        = process.env.APP_SECRET || "tkv-prod-2026";

// Health endpoint — pinged every 10 mins by cron-job.org to keep server alive
app.get("/health", (_, res) => res.json({ status: "ok" }));

// Scan endpoint — called by the iOS app when user taps Identify
app.post("/scan", async (req, res) => {
  try {
    const secret = req.headers["x-app-secret"];
    if (secret !== APP_SECRET) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "No image provided" });
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type":      "application/json",
        "x-api-key":         ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model:      "claude-sonnet-4-6",
        max_tokens: 1024,
        system:     "You are an expert horologist. Respond ONLY with valid JSON — no markdown, no backticks, no extra text.",
        messages: [{
          role: "user",
          content: [
            {
              type:   "image",
              source: { type: "base64", media_type: "image/jpeg", data: imageBase64 }
            },
            {
              type: "text",
              text: `Identify the watch in this image. Respond ONLY with this JSON:
{
  "brand": "",
  "model": "",
  "reference": "",
  "caseMaterial": "",
  "dialColor": "",
  "movement": "",
  "complications": "",
  "diameter": "",
  "year": "",
  "confidence": "high or medium or low",
  "notes": "",
  "isWatch": true
}
If no watch is present set isWatch to false.`
            }
          ]
        }]
      })
    });

    const data    = await response.json();
    const rawText = data.content?.[0]?.text || "{}";

    const cleaned = rawText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const result = JSON.parse(cleaned);
    res.json(result);

  } catch (err) {
    console.error("Scan error:", err);
    res.status(500).json({ error: "Scan failed", detail: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`TimeKeeperVault scanner running on port ${PORT}`));
