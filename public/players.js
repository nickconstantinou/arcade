import { ensurePlayer, markProfile, profileScoreName, rememberLinkedPlayer, setProfileScoreName } from "./player-credit.js";

const $ = id => document.getElementById(id);
const medal = ["🥇", "🥈", "🥉"];
let games, me, activeGame, request = 0, period = "week", metric = "plays", panel;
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
  $("closePlayers").hidden = name === "My profile" && !me?.name && !profileScoreName();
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
  let response = await api("me");
  if (!response.profile) {
    markProfile(null);
    await ensurePlayer();
    response = await api("me");
  }
  me = response.profile;
  markProfile(me?.id);
  setProfileScoreName(me?.name);
  $("homePointsValue").textContent = `${count(me?.points ?? 0)} POINTS`;
  return me;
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
    $("closePlayers").hidden = !profile?.name;
    if (!profile?.name) {
      $("playerTitle").textContent = "Your leaderboard name";
      const name = element("input");
      name.required = true;
      name.minLength = 2;
      name.maxLength = 18;
      name.autocomplete = "off";
      try { name.value = localStorage.getItem("pnp-name") || ""; } catch {}
      return [
        element("p","Use the same leaderboard name on each device."),
        form("Save name",name,async value => {
          await api("create",{name:value});
          const named = await loadMe();
          rememberLinkedPlayer(profile?.id, named?.id);
          $("playersDialog").close();
          refreshMedals(activeGame);
          $("play").focus();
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
    for (const [value,label] of [["plays","Most plays"],["loyalty","Points"],["games","Games"]]) {
      const node = button(label,()=>{metric=value;showRankings();});
      node.setAttribute("aria-pressed",String(metric===value));
      controls.append(node);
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
export function requirePlayerName() {
  if (me?.name || profileScoreName()) return true;
  showMine();
  return false;
}

export function setupPlayers(registry) {
  games = registry;
  $("myProfile").onclick = showMine;
  $("homePoints").onclick = showMine;
  $("arcadeRankings").onclick = showRankings;
  $("closePlayers").onclick = () => { if (me?.name || profileScoreName()) $("playersDialog").close(); };
  $("playersDialog").addEventListener("cancel", event => {
    if (!me?.name && !profileScoreName()) event.preventDefault();
  });
  const refreshProfile = () => loadMe().then(profile => {
    if (!profile?.name && !$("playersDialog").open) showMine();
  }).catch(() => {});
  refreshProfile();
  addEventListener("pageshow", event => { if (event.persisted) refreshProfile(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshProfile(); });
  const id = new URLSearchParams(location.search).get("player");
  if (id) showPublic(id);
}
