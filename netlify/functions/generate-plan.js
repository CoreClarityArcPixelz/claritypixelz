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
    const { goal, targetGoal, prompt } = JSON.parse(event.body || "{}");
    const userGoal = (goal || targetGoal || prompt || "").trim();

    if (!userGoal) {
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

    const systemPrompt =
      "Du är en pedagogisk studiecoach. Skapa en tydlig, praktisk och strukturerad studieplan med grundläggande förkunskaper, delmål i ordning och första konkreta steg. Svara på samma språk som målet.";

    let planText = "";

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
                parts: [{ text: `Mål: ${userGoal}` }],
              },
            ],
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

      planText =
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
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Mål: ${userGoal}` },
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

      planText = data?.choices?.[0]?.message?.content?.trim() || "";
    }

    if (!planText) {
      return {
        statusCode: 500,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Tomt svar från AI-tjänsten." }),
      };
    }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        plan: planText,
        result: planText,
        text: planText,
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
