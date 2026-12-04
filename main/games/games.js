
import games from "./games.json" with { type: "json" };

const page = document.getElementById("page-container");

const API_URL = new URL("/api/play-count", import.meta.url);

const STORAGE_KEY = "mapleRecentlyPlayed";
const MAX_RECENT = 5;
const MAX_POPULAR = 3;

function getGameKey(game) {
  return game.slug || game.url;
}

// Backend: retrieve global play counts.
async function fetchGlobalPlayCounts() {
  try {
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Failed to retrieve play counts:", error);
    return {};
  }
}

// Backend: increment a game's global play count.
async function incrementGlobalPlayCount(gameData) {
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        gameKey: getGameKey(gameData),
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Failed to update global play count:", error);
    return null;
  }
}

// Find the most popular games.
function getMostPopular(globalCounts) {
  return games
    .filter((game) => {
      return (globalCounts[getGameKey(game)] || 0) > 0;
    })
    .sort((a, b) => {
      return (
        (globalCounts[getGameKey(b)] || 0) -
        (globalCounts[getGameKey(a)] || 0)
      );
    })
    .slice(0, MAX_POPULAR);
}

// Recently played games.
function getRecentlyPlayed() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY)
    ) || [];

    return saved
      .map((key) =>
        games.find((game) => getGameKey(game) === key)
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

function saveRecentlyPlayed(gameData) {
  const key = getGameKey(gameData);

  let recent = getRecentlyPlayed().filter(
    (game) => getGameKey(game) !== key
  );

  recent.unshift(gameData);
  recent = recent.slice(0, MAX_RECENT);

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(recent.map(getGameKey))
    );
  } catch (error) {
    console.error("Failed to save recently played:", error);
  }
}

// Create a game button.
function createGameButton(gameData, index) {
  const btn = document.createElement("button");

  btn.id = `game-${index}`;
  btn.className = "game-card";
  btn.textContent = gameData.name;

  btn.addEventListener("click", async () => {
    // Save locally immediately.
    saveRecentlyPlayed(gameData);

    // Update the backend.
    await incrementGlobalPlayCount(gameData);

    // Open the game.
    loadGame(gameData);
  });

  return btn;
}

// Create all game sections.
async function createGameButtons() {
  page.innerHTML = "";

  const globalCounts = await fetchGlobalPlayCounts();

  // All games.
  const gameSection = document.createElement("section");
  gameSection.className = "game-section";

  const heading = document.createElement("h2");
  heading.textContent = "All Games";

  const menu = document.createElement("div");
  menu.id = "game-menu";
  menu.className = "game-grid";

  games.forEach((gameData, index) => {
    menu.appendChild(
      createGameButton(gameData, `all-${index}`)
    );
  });

  gameSection.append(heading, menu);
  page.appendChild(gameSection);

  // Most popular.
  const popularGames = getMostPopular(globalCounts);

  if (popularGames.length > 0) {
    const popularSection = document.createElement("section");
    popularSection.className = "game-section";

    const popularHeading = document.createElement("h2");
    popularHeading.textContent = "Most Popular";

    const popularMenu = document.createElement("div");
    popularMenu.className = "game-grid";
    popularMenu.id = "popular-games";

    popularGames.forEach((gameData, index) => {
      popularMenu.appendChild(
        createGameButton(gameData, `popular-${index}`)
      );
    });

    popularSection.append(popularHeading, popularMenu);
    page.appendChild(popularSection);
  }

  // Recently played.
  const recentGames = getRecentlyPlayed();

  if (recentGames.length > 0) {
    const recentSection = document.createElement("section");
    recentSection.className = "game-section";

    const recentHeading = document.createElement("h2");
    recentHeading.textContent = "Recently Played";

    const recentMenu = document.createElement("div");
    recentMenu.className = "game-grid";
    recentMenu.id = "recent-games";

    recentGames.forEach((gameData, index) => {
      recentMenu.appendChild(
        createGameButton(gameData, `recent-${index}`)
      );
    });

    recentSection.append(recentHeading, recentMenu);
    page.appendChild(recentSection);
  }
}

// Load an individual game.
async function loadGame(gameData) {
  page.innerHTML = `
    <div id="loading">
      Loading ${gameData.name}...
    </div>
  `;

  try {
    const gameURL = new URL(gameData.url, import.meta.url);

    const response = await fetch(gameURL);

    if (!response.ok) {
      throw new Error(`HTTP status ${response.status}`);
    }

    let html = await response.text();

    // Preserve relative asset paths inside the game.
    const baseURL = new URL(".", gameURL).href;

    const baseTag = `<base href="${baseURL}">`;

    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(
        /<head([^>]*)>/i,
        `<head$1>${baseTag}`
      );
    } else {
      html = `<!doctype html><head>${baseTag}</head>${html}`;
    }

    const blob = new Blob([html], {
      type: "text/html",
    });

    const blobURL = URL.createObjectURL(blob);

    page.innerHTML = `
      <button id="back-button" class="back-button">
        BACK
      </button>

      <iframe
        id="game-frame"
        sandbox="allow-scripts allow-same-origin allow-downloads"
        src="${blobURL}"
        title="${gameData.name}"
      ></iframe>
    `;

    document
      .getElementById("back-button")
      .addEventListener("click", () => {
        URL.revokeObjectURL(blobURL);
        createGameButtons();
      });

  } catch (error) {
    console.error("Game loading error:", error);

    page.innerHTML = `
      <div class="game-error">
        <h2>Failed to load ${gameData.name}</h2>
        <p>${error.message}</p>

        <button id="retry-button">RETRY</button>
        <button id="back-button">BACK</button>
      </div>
    `;

    document
      .getElementById("retry-button")
      .addEventListener("click", () => {
        loadGame(gameData);
      });

    document
      .getElementById("back-button")
      .addEventListener("click", () => {
        createGameButtons();
      });
  }
}

// Start the page.
createGameButtons();
