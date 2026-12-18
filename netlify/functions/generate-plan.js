async function activateOneClickMission() {
  const trimmedGoal = userGoalInput.trim();
  if (!trimmedGoal) {
    alert("Skriv in ditt mål i rutan först!");
    const inputEl = document.getElementById('goalInput');
    if (inputEl) inputEl.focus();
    return;
  }

  // Skapa en säker nyckel för localStorage (fungerar med å, ä, ö)
  const cacheKey = `cca_plan_cache_${encodeURIComponent(trimmedGoal.toLowerCase())}`;
  const cachedPlan = localStorage.getItem(cacheKey);

  // Om planen redan finns sparad lokalt, visa den direkt utan API-anrop
  if (cachedPlan) {
    lastGeneratedPlan = cachedPlan;
    openPlanFullscreen(lastGeneratedPlan);
    return;
  }

  if (getUsageCount() >= DAILY_LIMIT) {
    openPlanFullscreen(
      "Du har använt dagens 2 studieplaner. Nya platser öppnas automatiskt vid midnatt — välkommen tillbaka då!\n\nYou have used your 2 study plans for today. New spots open automatically at midnight — welcome back then!",
      0,
      "DAGENS KVOT ÄR UPPNÅDD (2/2)"
    );
    return;
  }

  const btn = document.getElementById('generatePlanBtn');
  const fullPrompt = STUDY_PLAN_PROMPT + '"' + trimmedGoal + '"';

  if (btn) btn.disabled = true;
  showLoadingScreen();

  try {
    const res = await fetch("/.netlify/functions/generate-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: fullPrompt })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || "Något gick fel på servern.");
    }

    lastGeneratedPlan = data.plan || "Inget svar mottogs.";
    
    // Spara i localStorage för framtida snabbhämtning
    try {
      localStorage.setItem(cacheKey, lastGeneratedPlan);
    } catch (e) {
      console.warn("Kunde inte spara i localStorage:", e);
    }

    incrementUsageCount();
    hideLoadingScreen();
    openPlanFullscreen(lastGeneratedPlan);
    downloadGeneratedPlan();
    renderScreen();
  } catch (err) {
    hideLoadingScreen();
    openPlanFullscreen("Kunde inte hämta studieplanen: " + err.message, 0, "NÅGOT GICK FEL");
  } finally {
    if (btn) btn.disabled = false;
  }
}
