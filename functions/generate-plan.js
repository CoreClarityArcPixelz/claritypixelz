exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const rawGoal = (body.goal || body.targetGoal || body.prompt || "").trim();

    if (!rawGoal) {
      return {
        statusCode: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Saknar mål i förfrågan." }),
      };
    }

    const geminiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.API_KEY;

    const openaiKey = process.env.OPENAI_API_KEY;

    if (!geminiKey && !openaiKey) {
      return {
        statusCode: 500,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          error: "Ingen API-nyckel hittades i Netlify (Keys and secrets).",
        }),
      };
    }

    const systemPrompt = `Du är studiearkitekt för CORE CLARITY ARCHIVES — LEARN 2 LEARN.
Returnera ENBART giltig JSON (ingen markdown, inga \`\`\`-block) med exakt denna struktur:
{
  "shortTitle": "Kort titel på studieplanen (max 6 ord)",
  "shortSummary": "Mycket kort sammanfattning (1–2 korta meningar) av målet och de 4 delarna.",
  "parts": [
    {
      "titleSv": "Del 1: Grunden",
      "titleEn": "Part 1: The Foundation",
      "milestones": [
        "Delmoment 1 på svenska / Milestone 1 in English",
        "Delmoment 2 på svenska / Milestone 2 in English",
        "Delmoment 3 på svenska / Milestone 3 in English"
      ],
      "searchQuery1": "kort träffsäker sökfras 1",
      "searchQuery2": "kort träffsäker sökfras 2"
    },
    {
      "titleSv": "Del 2: Byggstenarna",
      "titleEn": "Part 2: The Building Blocks",
      "milestones": ["...", "...", "..."],
      "searchQuery1": "...",
      "searchQuery2": "..."
    },
    {
      "titleSv": "Del 3: Fördjupning",
      "titleEn": "Part 3: Deepening",
      "milestones": ["...", "...", "..."],
      "searchQuery1": "...",
      "searchQuery2": "..."
    },
    {
      "titleSv": "Del 4: Praktik & Mästerskap",
      "titleEn": "Part 4: Practice & Mastery",
      "milestones": ["...", "...", "..."],
      "searchQuery1": "...",
      "searchQuery2": "..."
    }
  ],
  "bonusPlatforms": [
    { "name": "Khan Academy", "url": "https://www.khanacademy.org", "desc": "Gratis förklaringar och övningar i grundläggande ämnen." },
    { "name": "freeCodeCamp", "url": "https://www.freecodecamp.org", "desc": "Praktiska kurser i kodning, data och teknik." },
    { "name": "MIT OpenCourseWare", "url": "https://ocw.mit.edu", "desc": "Fria kursmaterial och föreläsningar från MIT." },
    { "name": "Coursera (Free / Audit)", "url": "https://www.coursera.org", "desc": "Många kurser går att följa kostnadsfritt i granskningsläge." }
  ]
}`;

    let rawText = "";

    if (geminiKey) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: "user",
                parts: [{ text: `Skapa studieplan för målet: ${rawGoal}` }],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
            },
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return {
          statusCode: response.status,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            error: data?.error?.message || "Fel vid anrop till Gemini API.",
          }),
        };
      }

      rawText =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "";
    } else if (openaiKey) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Skapa studieplan för målet: ${rawGoal}` },
          ],
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        return {
          statusCode: response.status,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            error: data?.error?.message || "Fel vid anrop till OpenAI API.",
          }),
        };
      }

      rawText = data?.choices?.[0]?.message?.content?.trim() || "";
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(cleanedJson);

    const parts = Array.isArray(parsed.parts) && parsed.parts.length > 0
      ? parsed.parts.map((part, idx) => {
          const q1 = (part.searchQuery1 || `${rawGoal} del ${idx + 1} guide`).trim();
          const q2 = (part.searchQuery2 || `${rawGoal} part ${idx + 1} tutorial`).trim();
          return {
            titleSv: part.titleSv || `Del ${idx + 1}`,
            titleEn: part.titleEn || `Part ${idx + 1}`,
            milestones: Array.isArray(part.milestones) ? part.milestones : [],
            links: [
              {
                label: `YouTube: ${q1}`,
                url: `[https://www.youtube.com/results?search_query=$](https://www.youtube.com/results?search_query=$){encodeURIComponent(q1)}`,
              },
              {
                label: `Guide & sök: ${q2}`,
                url: `[https://www.google.com/search?q=$](https://www.google.com/search?q=$){encodeURIComponent(q2)}`,
              },
            ],
          };
        })
      : [];

    const bonusPlatforms =
      Array.isArray(parsed.bonusPlatforms) && parsed.bonusPlatforms.length > 0
        ? parsed.bonusPlatforms.slice(0, 5)
        : [
            { name: "Khan Academy", url: "[https://www.khanacademy.org](https://www.khanacademy.org)", desc: "Gratis förklaringar och övningar i grundläggande ämnen." },
            { name: "freeCodeCamp", url: "[https://www.freecodecamp.org](https://www.freecodecamp.org)", desc: "Praktiska kurser i kodning, data och teknik." },
            { name: "MIT OpenCourseWare", url: "[https://ocw.mit.edu](https://ocw.mit.edu)", desc: "Fria kursmaterial och föreläsningar från MIT." },
            { name: "Coursera (Free / Audit)", url: "[https://www.coursera.org](https://www.coursera.org)", desc: "Många kurser går att följa kostnadsfritt i granskningsläge." },
          ];

    const fallbackLines = [
      `CORE CLARITY ARCHIVES — LEARN 2 LEARN`,
      `Mål: ${rawGoal}`,
      ``,
      ...(parsed.shortSummary ? [parsed.shortSummary, ``] : []),
      ...parts.flatMap((p) => [
        `${p.titleSv} / ${p.titleEn}`,
        ...p.milestones.map((m, i) => `  ${i + 1}. ${m}`),
        `  Länk 1: ${p.links[0].url}`,
        `  Länk 2: ${p.links[1].url}`,
        ``,
      ]),
    ];

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        goal: rawGoal,
        shortTitle: parsed.shortTitle || `Studieplan: ${rawGoal}`,
        shortSummary:
          parsed.shortSummary ||
          `En 4-delad studieplan för "${rawGoal}" med 2 fungerande länkar per del i den nedladdade filen.`,
        parts,
        bonusPlatforms,
        plan: fallbackLines.join("\n"),
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        error: err?.message || "Oväntat fel i funktionen.",
      }),
    };
  }
};
