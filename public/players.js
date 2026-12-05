import { ensurePlayer, markProfile, rememberLinkedPlayer, setProfileScoreName } from "./player-credit.js";
import { menuURL, shareArcade, challengeURL } from "./arcade.js";
import { savedGameStatus } from "./saved-game.js";

const $ = id => document.getElementById(id);
const medal = ["🥇", "🥈", "🥉"];
let games, me, competition, activeGame, request = 0, profileRequest = 0, period = "week", metric = "plays", panel;
const title = game => games.find(entry => entry.id === game)?.name || game;
const count = value => Number(value).toLocaleString();
const duration = seconds => {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes/60)}h ${minutes%60}m`;
};

async function api(action, body) {
  const response = await fetch("/api/players/" + action, body === undefined ? {} : {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Player features are unavailable.");
  return data;
}
function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(label, action) {
  const node = element("button", label);
  node.className = "abtn";
  node.type = "button";
  node.onclick = action;
  return node;
}
function profileLink(row) {
  const link = element("a", row.name);
  link.href = "/?player=" + encodeURIComponent(row.id);
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showPublic(row.id);
  };
  return link;
}
function open(name, render) {
  const token = ++request;
  panel = $("playerPanel");
  $("playerTitle").textContent = name;
  $("closePlayers").hidden = false;
  panel.replaceChildren(element("p", "Loading…"));
  if (!$("playersDialog").open) {
    $("settings").close();
    $("playersDialog").showModal();
  }
  Promise.resolve().then(render).then(nodes => {
    if (token === request && $("playersDialog").open) panel.replaceChildren(...nodes);
  }).catch(error => {
    if (token === request) panel.replaceChildren(element("p", error.message || "Player features are unavailable."));
  });
}
function field(label, input) {
  const wrapper = element("label", label);
  wrapper.append(input);
  return wrapper;
}
function form(label, input, callback) {
  const node = element("form");
  const submit = element("button", label);
  submit.className = "abtn";
  const message = element("p");
  message.setAttribute("role","status");
  node.append(field("Name", input), submit, message);
  node.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    try { await callback(input.value.trim()); }
    catch (error) { message.textContent = error.message; }
    finally { submit.disabled = false; }
  };
  return node;
}
async function loadMe() {
  const version = ++profileRequest;
  let response = await api("me");
  if (!response.profile) {
    markProfile(null);
    await ensurePlayer();
    response = await api("me");
  }
  if (version !== profileRequest) return me ?? response.profile;
  me = response.profile;
  competition = response.competition;
  markProfile(me?.id);
  setProfileScoreName(me?.name);
  $("homePointsValue").textContent = `${count(me?.points ?? 0)} POINTS`;
  $("homeStatus").textContent = "";
  renderHome();
  return me;
}

function gameLink(game, label, target = null, direct = false) {
  const link = element("a", label);
  const update = () => {
    const entry = games.find(item => item.id === game);
    const path = direct && entry && !savedGameStatus(game) ? entry.url : menuURL(game);
    const url = challengeURL(path, target);
    link.href = url.pathname + url.search + url.hash;
  };
  update();
  // Recheck on activation: a save may have appeared since the home was rendered.
  if (direct) link.addEventListener("click", update);
  link.className = "abtn";
  return link;
}

let hadUnread = false;
function renderHome() {
  if (!games) return;
  $("homeWelcome").textContent = me?.name ? `Welcome back, ${me.name}` : "Play as a guest or set a name to share your progress across devices.";
  $("homeName").textContent = me?.name ? "My profile" : "Set my name";
  const summary = $("homeSummary");
  summary.hidden = !competition;
  summary.replaceChildren();
  if (competition) {
    for (const [label, value] of [["Crowns", competition.crowns], ["Top-ten games", competition.topTen],
      ["Personal bests", Object.keys(me?.bests || {}).length]]) {
      const item = element("div");
      item.append(element("strong", count(value)), element("span", label));
      summary.append(item);
    }
  }
  const notifications = $("homeNotifications");
  const unread = competition?.unread || 0;
  notifications.hidden = !competition;
  $("homeNotificationTitle").textContent = unread ? `Notifications · ${unread} new` : "Notifications";
  if (unread && !hadUnread) notifications.open = true;
  hadUnread = !!unread;
  const alerts = $("homeAlerts");
  alerts.replaceChildren();
  const items = [...(competition?.alerts || [])].sort((a,b)=>Number(b.unread)-Number(a.unread));
  if (!items.length) alerts.append(element("p","No new rival activity. Choose a game to set a record."));
  for (const alert of items) {
    const card = element("article");
    card.className = "home-alert";
    const heading = alert.kind === "overtake" ? (alert.lostCrown ? "Crown lost" : alert.leftTopTen ? "Top ten lost" : "Score beaten")
      : alert.kind === "reclaimed" ? "Position reclaimed" : "New personal best";
    card.append(element("h3", `${heading} · ${title(alert.game)}${alert.unread ? " · NEW" : ""}`));
    if (alert.kind === "overtake") {
      const movement = alert.latestFromPosition == null ? "" : ` from #${alert.latestFromPosition}`;
      card.append(element("p", `${alert.rival} scored ${count(alert.rivalScore)} against your ${count(alert.score)}. Latest overtake${movement}: ${alert.toPosition === null ? "outside top ten" : "#"+alert.toPosition}.`));
      const reclaim = alert.reclaim;
      if (reclaim) {
        card.append(element("p", reclaim.achievable
          ? `Reclaim #${reclaim.position}: beat ${count(reclaim.target)}${games.find(game=>game.id===alert.game)?.low ? " (lower wins)" : ""}.`
          : `#${reclaim.position} is held at the score limit (${count(reclaim.target)}); a strict improvement is not possible.`));
      } else {
        card.append(element("p", "No current reclaim target."));
      }
    } else {
      card.append(element("p", alert.kind === "reclaimed" ? `You're back at #${alert.position} with ${count(alert.score)}.` : `Your new best is ${count(alert.score)}.`));
    }
    const actions = element("div");
    actions.className = "home-actions";
    const target = alert.kind === "overtake" ? (alert.reclaim?.achievable ? alert.reclaim.target : null) : alert.score;
    actions.append(gameLink(alert.game, alert.kind === "overtake" && target !== null ? "Rematch" : "Play again", target, true));
    if (target !== null) actions.append(button("Share challenge", event => shareArcade(event.currentTarget, alert.game, target)));
    const acknowledge = dismiss => async event => {
      const control = event.currentTarget;
      control.disabled = true;
      try {
        await api("competition",{game:alert.game,category:alert.category,id:alert.id,dismiss});
        await loadMe();
      } catch {
        $("homeStatus").textContent = "Could not update notifications. Try again when online.";
        control.disabled = false;
      }
    };
    if (alert.unread) actions.append(button("Mark read", acknowledge(false)));
    actions.append(button("Dismiss", acknowledge(true)));
    card.append(actions);
    alerts.append(card);
  }
  const list = $("homeGames");
  list.replaceChildren();
  const ordered = [...games].sort((a,b)=>Number(b.id===me?.favourite)-Number(a.id===me?.favourite));
  for (const game of ordered) {
    const link = gameLink(game.id, "");
    link.className = "home-game";
    link.append(element("strong", game.name));
    const standing = competition?.standings?.[game.id];
    const best = me?.bests?.[game.id];
    const saved = savedGameStatus(game.id);
    const notes = [game.id === me?.favourite ? "Favourite" : "", saved?.recovery ? "Saved run unavailable" : saved ? "Saved run" : "",
      standing ? `${standing.position === 1 ? "Crown" : "#"+standing.position} · Published ${count(standing.score)}` : "",
      best === undefined ? "" : `Best ${count(best)}`].filter(Boolean);
    link.append(element("span", notes.join(" · ") || game.tag));
    list.append(link);
  }
  const crownSection = $("homeCrownSection");
  crownSection.hidden = !competition;
  const crownBoard = $("homeCrowns");
  crownBoard.replaceChildren();
  const rows = competition?.ranking || [];
  if (!rows.length) crownBoard.append(element("p","No public verified crowns yet."));
  else crownBoard.append(table(["Place","Player","Crowns"], rows.slice(0,10).map((row,i)=>[
    String(i+1),profileLink(row),count(row.crowns)
  ])));
}
function stats(profile) {
  const plays = profile.games.reduce((sum, row) => sum+row.plays, 0);
  const seconds = profile.games.reduce((sum, row) => sum+row.seconds, 0);
  const summary = element("dl");
  const blocks = [
    ["Plays",count(plays)], ["Active time",duration(seconds)], ["Games tried",count(profile.games.length)],
    ["Points",count(profile.points)], ["Most played",profile.games.find(row => row.plays) ? title(profile.games[0].game) : "—"],
    ["Favourite",profile.favourite ? title(profile.favourite) : "—"],
  ];
  for (const [label,value] of blocks) {
    const item = element("div");
    item.append(element("dt",label),element("dd",value));
    summary.append(item);
  }
  const nodes = [summary];
  if (profile.medals.length) {
    nodes.push(element("h3","This week’s medals"));
    const medals = element("ul");
    for (const row of profile.medals) medals.append(element("li",`${medal[row.place-1]} ${row.game ? title(row.game) : "Across the arcade"}`));
    nodes.push(medals);
  }
  const byGame = new Map(profile.games.map(row => [row.game,row]));
  const rows = [...new Set([...byGame.keys(),...Object.keys(profile.bests)])];
  if (rows.length) {
    nodes.push(element("h3","By game"));
    nodes.push(table(["Game","Plays","Time","Best"], rows.map(game => [
      title(game),count(byGame.get(game)?.plays ?? 0),duration(byGame.get(game)?.seconds ?? 0),
      profile.bests[game] === undefined ? "—" : count(profile.bests[game]),
    ])));
  }
  return nodes;
}
function table(headers, rows) {
  const node = element("table");
  const head = node.createTHead().insertRow();
  headers.forEach(header => head.append(element("th", header)));
  const body = node.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().append(value);
  }
  return node;
}
function showPublic(id) {
  open("Player profile",async () => {
    const {profile} = await api("profile?id="+encodeURIComponent(id));
    return [element("h3",profile.name),...stats(profile)];
  });
}
function showMine() {
  open("My profile",async () => {
    const profile = await loadMe();
    $("closePlayers").hidden = false;
    if (!profile?.name) {
      $("playerTitle").textContent = "Your leaderboard name";
      const name = element("input");
      name.required = true;
      name.minLength = 2;
      name.maxLength = 18;
      name.autocomplete = "off";
      try { name.value = localStorage.getItem("pnp-name") || ""; } catch {}
      return [
        element("p","Naming is optional. Use the same leaderboard name on each device to share your profile."),
        form("Save name",name,async value => {
          await api("create",{name:value});
          const named = await loadMe();
          rememberLinkedPlayer(profile?.id, named?.id);
          $("playersDialog").close();
          refreshMedals(activeGame);
          ($("home").hidden ? $("play") : $("homeName")).focus();
        }),
      ];
    }
    const favourite = element("select");
    favourite.add(new Option("None", ""));
    games.forEach(game => favourite.add(new Option(game.name,game.id)));
    favourite.value = profile.favourite || "";
    const listed = element("input");
    listed.type = "checkbox";
    listed.checked = !!profile.listed;
    const message = element("p");
    message.setAttribute("role","status");
    return [element("h3",profile.name),...stats(profile),field("Favourite game",favourite),
      field("Join public rankings and show my play stats",listed), message,
      button("Save settings", async event => {
        event.target.disabled = true;
        try { await api("settings",{listed:listed.checked,favourite:favourite.value || null}); refreshMedals(activeGame); showMine(); }
        catch (error) { message.textContent = error.message; }
        finally { event.target.disabled = false; }
      }),
    ];
  });
}
function showRankings() {
  open("Arcade rankings",async () => {
    const controls = element("div");
    controls.className = "ranking-controls";
    for (const [value,label] of [["plays","Most plays"],["loyalty","Points"],["games","Games"],["crowns","Crowns"]]) {
      const node = button(label,()=>{metric=value;showRankings();});
      node.setAttribute("aria-pressed",String(metric===value));
      controls.append(node);
    }
    if (metric === "crowns") {
      await loadMe();
      const rows = competition?.ranking || [];
      return [controls, element("p","Current verified first places across all games."),
        ...(rows.length ? [table(["Place","Player","Crowns"], rows.map((row,i)=>[
          String(i+1),profileLink(row),count(row.crowns)
        ]))] : [element("p","No public verified crowns yet.")])];
    }
    const range = element("select");
    range.add(new Option("This week","week"));
    range.add(new Option("All time","all"));
    range.value = period;
    range.onchange = () => { period=range.value;showRankings(); };
    if (metric === "games") {
      const {games: rows} = await api("games?period="+period);
      return [controls, field("Time period",range), table(["Game","Plays"],
        rows.map(row => [title(row.game),count(row.plays)]))];
    }
    const rows = (await api("rankings?period="+period))[metric];
    const empty = me?.listed ? [element("p","No players on this board yet.")] : [
      element("p", me?.name ? "Your profile is private." : "Enter your leaderboard name to appear here."),
      button(me?.name ? "Profile settings" : "Set your name",showMine),
    ];
    return [controls, field("Time period",range),
      ...(rows.length ? [table(["Place","Player",metric==="plays" ? "Plays" : "Points"],rows.map((row,i)=>[
        medal[i] || String(i+1),profileLink(row), count(metric==="plays" ? row.plays : row.points),
      ]))] : empty),
    ];
  });
}
export async function refreshMedals(game) {
  if (!game) return;
  activeGame = game;
  const strip = $("gameMedals");
  strip.replaceChildren();
  try {
    const rows = (await api("rankings?game="+encodeURIComponent(game.id))).plays.slice(0,3);
    if (activeGame !== game || !rows.length) return;
    strip.append(element("span","MOST PLAYED · THIS WEEK"));
    rows.forEach((row,i) => {
      const item = element("span",medal[i]+" ");
      item.append(profileLink(row));
      item.title = `${row.plays} plays`;
      strip.append(item);
    });
  } catch { /* Leaderboards work without profile rankings. */ }
}
export function setupPlayers(registry) {
  games = registry;
  $("myProfile").onclick = showMine;
  $("homePoints").onclick = showMine;
  $("arcadeRankings").onclick = showRankings;
  $("homeName").onclick = showMine;
  $("closePlayers").onclick = () => $("playersDialog").close();
  renderHome();
  const refreshProfile = () => {
    const version = profileRequest + 1;
    return loadMe().catch(() => {
      if (version !== profileRequest) return;
      // Do not display stale competitive targets as current when the refresh fails.
      competition = null;
      renderHome();
      $("homeStatus").textContent = "Competition is temporarily offline. You can still play.";
    });
  };
  refreshProfile();
  addEventListener("pageshow", event => { if (event.persisted) refreshProfile(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshProfile(); });
  addEventListener("storage", renderHome);
  const id = new URLSearchParams(location.search).get("player");
  if (id) showPublic(id);
}
