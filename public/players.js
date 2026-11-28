import { markProfile } from "./player-credit.js";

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
  node.append(field(label === "Create profile" ? "Nickname" : "Recovery code", input), submit, message);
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
  const response = await api("me");
  me = response.profile;
  markProfile(me?.id);
  return me;
}
function stats(profile) {
  const plays = profile.games.reduce((sum, row) => sum+row.plays, 0);
  const seconds = profile.games.reduce((sum, row) => sum+row.seconds, 0);
  const summary = element("dl");
  const blocks = [
    ["Plays",count(plays)], ["Active time",duration(seconds)], ["Games tried",count(profile.games.length)],
    ["Loyalty",count(profile.points)], ["Most played",profile.games.find(row => row.plays) ? title(profile.games[0].game) : "—"],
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
    if (!profile) {
      const name = element("input");
      name.required = true;
      name.minLength = 2;
      name.maxLength = 18;
      name.autocomplete = "off";
      const code = element("input");
      code.required = true;
      code.autocomplete = "off";
      code.setAttribute("autocapitalize","off");
      code.spellcheck = false;
      code.maxLength = 32;
      return [
        element("p","Create a profile to keep your play stats and earn loyalty points. Your profile stays private until you join the rankings."),
        form("Create profile",name,async value => {
          const {code: secret} = await api("create",{name:value});
          loadMe().catch(() => {});
          open("Save your recovery code", () => {
            const key = element("input");
            key.readOnly = true;
            key.value = secret;
            key.setAttribute("aria-label","Recovery code");
            key.onclick = () => key.select();
            return [element("p","Keep this code private. It signs you in on another device and is shown here once."),key,
              button("Copy code", async event => {
                try { await navigator.clipboard.writeText(secret); event.target.textContent = "Copied"; }
                catch { key.select(); }
              }),button("My profile",showMine)];
          });
        }),
        element("h3","Already have a profile?"),
        form("Recover profile",code,async value => { await api("recover",{code:value}); showMine(); }),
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
      button("Preview public profile", () => open(profile.name, () => [
        element("p","This is how your play stats look in a public profile."),...stats(profile),button("My profile",showMine),
      ])),
      button("Sign out", async () => {
        try { await api("logout",{}); markProfile(false); showMine(); }
        catch (error) { message.textContent = error.message; }
      }),
    ];
  });
}
function showRankings() {
  open("Arcade rankings",async () => {
    const controls = element("div");
    controls.className = "ranking-controls";
    for (const [label,selected,change] of [
      ["Most plays",metric==="plays",()=>{metric="plays";}],
      ["Loyalty points",metric==="loyalty",()=>{metric="loyalty";}],
      ["This week",period==="week",()=>{period="week";}],
      ["All time",period==="all",()=>{period="all";}],
    ]) {
      const node = button(label,()=>{change();showRankings();});
      node.setAttribute("aria-pressed",String(selected));
      controls.append(node);
    }
    const rows = (await api("rankings?period="+period))[metric];
    return [controls, ...(metric === "loyalty" ? [
      element("p","Earn 10 points for a qualifying play and 1 per active minute, up to 120 time points a day. A play qualifies at two active minutes or a result after five seconds."),
    ] : [element("p","Weekly rankings reset on Monday at 00:00 UTC.")]),
      rows.length ? table(["Place","Player",metric==="plays" ? "Plays" : "Points"],rows.map((row,i)=>[
        medal[i] || String(i+1),profileLink(row), count(metric==="plays" ? row.plays : row.points),
      ])) : element("p","No ranked players yet. Join from My profile."),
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
  $("arcadeRankings").onclick = showRankings;
  $("closePlayers").onclick = () => $("playersDialog").close();
  loadMe().catch(() => {});
  const id = new URLSearchParams(location.search).get("player");
  if (id) showPublic(id);
}
