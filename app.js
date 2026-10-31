import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

const $ = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const VIT_EMAIL = /@vitbhopal\.ac\.in$/i;
const dbReady = /^https:\/\//.test(SUPABASE_URL) && !SUPABASE_URL.includes("PASTE_") && !SUPABASE_ANON_KEY.includes("PASTE_");
const db = dbReady ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
let user = null;
let communities = [];
let activeCommunity = null;
let currentFeed = "home";
let authMode = "signin";
let toastTimer;

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const initials = (name = "?") => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
const relativeTime = (value) => {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
const notify = (message) => {
  const toast = $("#toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
};
const setError = (element, message) => { element.textContent = message; element.hidden = !message; };
const communityById = (id) => communities.find((community) => community.id === id);
const displayName = (record) => record?.profiles?.display_name || "Campus student";

function showAuth(mode = "signin") {
  authMode = mode; const signup = mode === "signup";
  $("#auth-title").textContent = signup ? "Join your campus" : "Your campus account";
  $("#auth-subtitle").textContent = signup ? "Create an account with your VIT Bhopal email." : "Use your VIT Bhopal email to join the conversation.";
  $("#auth-submit").innerHTML = `${signup ? "Create account" : "Sign in"} <span>↗</span>`;
  $("#auth-switch-copy").textContent = signup ? "Already have an account?" : "New to VITverse?";
  $("#auth-switch").textContent = signup ? "Sign in" : "Create account";
  $("#display-name-label").hidden = !signup;
  $("#auth-password").autocomplete = signup ? "new-password" : "current-password";
  $("#auth-dialog").showModal(); setError($("#auth-error"), "");
}

function renderAccount() {
  $("#open-auth").hidden = Boolean(user);
  $("#user-avatar").hidden = !user;
  if (user) {
    const name = user.user_metadata?.display_name || user.email?.split("@")[0] || "Student";
    $("#user-avatar").textContent = initials(name); $("#user-avatar").title = `${name} · click to sign out`;
    $("#welcome-join").textContent = "Explore your campus feed ↗";
  } else {
    $("#welcome-join").innerHTML = 'Join the conversation <span>↗</span>';
  }
}

async function loadCommunities() {
  if (!db) {
    communities = [
      { id: "sample-1", slug: "campus-life", name: "Campus life", description: "The everyday bits, big and small.", accent: "mint" },
      { id: "sample-2", slug: "academics", name: "Academics", description: "Questions, resources, and study talk.", accent: "blue" },
      { id: "sample-3", slug: "clubs-events", name: "Clubs & events", description: "Find a club, share an event, meet people.", accent: "lilac" },
      { id: "sample-4", slug: "hostel-life", name: "Hostel life", description: "The joys and chaos of living on campus.", accent: "peach" },
      { id: "sample-5", slug: "placements", name: "Placements", description: "Experiences, preparation, and opportunities.", accent: "yellow" },
      { id: "sample-6", slug: "tech-and-projects", name: "Tech & projects", description: "Build things and learn together.", accent: "mint" },
      { id: "sample-7", slug: "ask-campus", name: "Ask campus", description: "Questions for people who know the place.", accent: "blue" },
    ];
  } else {
    const { data, error } = await db.from("communities").select("id,slug,name,description,accent").order("name");
    if (error) { notify(`Could not load communities: ${error.message}`); return; }
    communities = data || [];
  }
  $("#community-list").innerHTML = communities.map((c) => `<button class="community-nav" data-community="${c.id}"><span class="community-hash ${escapeHtml(c.accent)}">#</span>${escapeHtml(c.name)}</button>`).join("");
  $("#trending-communities").innerHTML = communities.slice(0, 4).map((c, index) => `<button class="trending-item" data-community="${c.id}"><span class="trend-number">0${index + 1}</span><span class="trend-text"><strong>${escapeHtml(c.name)}</strong><small>c/${escapeHtml(c.slug)}</small></span><span class="trend-arrow">↗</span></button>`).join("");
  $("#post-community").innerHTML = communities.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  $("#all-communities").innerHTML = communities.map((c) => `<button class="all-community" data-community="${c.id}"><span class="community-hash ${escapeHtml(c.accent)}">#</span><span><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.description)}</small></span><span class="trend-arrow">→</span></button>`).join("");
}

function postTemplate(post, stats) {
  const community = communityById(post.community_id);
  const name = displayName(post);
  const score = stats?.score || 0;
  const myVote = stats?.my_vote || 0;
  return `<article class="post-card" data-post="${post.id}">
    <div class="post-accent ${escapeHtml(community?.accent || "mint")}"></div>
    <div class="post-main"><div class="post-meta"><button class="post-community" data-community="${community?.id || ""}"><span class="mini-hash">#</span> ${escapeHtml(community?.name || "Campus")}</button><span class="meta-dot">·</span><span class="post-author-avatar">${escapeHtml(initials(name))}</span><span class="post-author">${escapeHtml(name)}</span><span class="meta-dot">·</span><time>${relativeTime(post.created_at)}</time><button class="post-more" data-report="${post.id}" title="Report post" aria-label="Report post">···</button></div>
    <button class="post-title-button" data-open-post="${post.id}"><h3>${escapeHtml(post.title)}</h3></button><p class="post-excerpt">${escapeHtml(post.body.length > 240 ? `${post.body.slice(0, 240)}…` : post.body)}</p>
    <div class="post-actions"><div class="vote-group"><button class="vote-button ${myVote === 1 ? "voted" : ""}" data-vote="1" aria-label="Upvote">↑</button><span class="vote-count">${score}</span><button class="vote-button down ${myVote === -1 ? "voted" : ""}" data-vote="-1" aria-label="Downvote">↓</button></div><button class="post-action" data-open-post="${post.id}"><span>◌</span> ${stats?.comment_count || 0} comments</button><button class="post-action share-action" data-share="${post.id}"><span>↗</span> Share</button></div></div></article>`;
}

async function loadPosts() {
  const list = $("#post-list"); list.innerHTML = '<div class="loading-card"></div><div class="loading-card"></div>';
  if (!db) {
    list.innerHTML = '<div class="setup-hint"><div class="setup-sparkle">✳</div><strong>Your campus is waiting.</strong><p>Connect the Supabase project to load the live VITverse community.</p><span>Setup mode · community preview</span></div>';
    $("#empty-state").hidden = true; return;
  }
  if (!user) {
    list.innerHTML = '<div class="setup-hint"><div class="setup-sparkle">⌑</div><strong>A verified student community.</strong><p>Sign in with your VIT Bhopal email to see posts and take part.</p><button class="primary-button" id="signin-feed">Sign in to continue <span>↗</span></button></div>';
    $("#signin-feed").addEventListener("click", () => showAuth()); return;
  }
  let query = db.from("posts").select("id,community_id,author_id,title,body,created_at,is_removed,profiles!posts_author_id_fkey(display_name)").eq("is_removed", false).order("created_at", { ascending: false }).limit(50);
  if (activeCommunity) query = query.eq("community_id", activeCommunity);
  const term = $("#search").value.trim();
  if (term.length > 1) query = query.or(`title.ilike.%${term.replace(/[,()%]/g, " ") }%,body.ilike.%${term.replace(/[,()%]/g, " ") }%`);
  const { data, error } = await query;
  if (error) { list.innerHTML = `<div class="error-card">We couldn’t load the feed. ${escapeHtml(error.message)}</div>`; return; }
  if (!data?.length) { list.innerHTML = ""; $("#empty-state").hidden = false; return; }
  const { data: statsRows, error: statsError } = await db.rpc("get_post_stats", { target_post_ids: data.map((post) => post.id) });
  if (statsError) { list.innerHTML = `<div class="error-card">Feed setup needs attention: ${escapeHtml(statsError.message)}</div>`; return; }
  const stats = new Map((statsRows || []).map((row) => [row.post_id, row]));
  let ordered = [...data];
  if (currentFeed === "top") ordered.sort((a, b) => (stats.get(b.id)?.score || 0) - (stats.get(a.id)?.score || 0));
  if (currentFeed === "home") ordered = ordered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  list.innerHTML = ordered.map((post) => postTemplate(post, stats.get(post.id))).join("");
  $("#empty-state").hidden = true;
}

async function loadPostDetail(postId) {
  if (!db || !user) return showAuth();
  const detail = $("#detail-content"); detail.innerHTML = '<div class="loading-card"></div>'; $("#detail-dialog").showModal();
  const { data: post, error } = await db.from("posts").select("id,community_id,author_id,title,body,created_at,profiles!posts_author_id_fkey(display_name)").eq("id", postId).single();
  if (error || !post) { detail.innerHTML = '<div class="error-card">This post is unavailable.</div>'; return; }
  const { data: comments, error: commentsError } = await db.from("comments").select("id,author_id,body,created_at,profiles!comments_author_id_fkey(display_name)").eq("post_id", postId).eq("is_removed", false).order("created_at", { ascending: true });
  const community = communityById(post.community_id);
  detail.innerHTML = `<div class="modal-eyebrow">${escapeHtml(community?.name || "CAMPUS")}</div><h2>${escapeHtml(post.title)}</h2><div class="detail-author">by ${escapeHtml(displayName(post))} · ${relativeTime(post.created_at)}</div><p class="detail-body">${escapeHtml(post.body)}</p><div class="comment-heading"><h3>Comments <span>${comments?.length || 0}</span></h3></div><form id="comment-form" class="comment-form"><textarea id="comment-body" rows="3" maxlength="5000" placeholder="Add something thoughtful…" required></textarea><button class="primary-button" type="submit">Comment <span>↗</span></button></form>${commentsError ? '<div class="form-error">Comments are temporarily unavailable.</div>' : `<div class="comment-list">${(comments || []).map((c) => `<div class="comment"><span class="comment-avatar">${escapeHtml(initials(displayName(c)))}</span><div><div class="comment-meta"><strong>${escapeHtml(displayName(c))}</strong><time>${relativeTime(c.created_at)}</time></div><p>${escapeHtml(c.body)}</p></div></div>`).join("") || '<div class="no-comments">No comments yet. Start the conversation.</div>'}</div>`}`;
  $("#comment-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const body = $("#comment-body").value.trim(); if (!body) return;
    const { error: addError } = await db.from("comments").insert({ post_id: postId, author_id: user.id, body });
    if (addError) { notify(`Comment not posted: ${addError.message}`); return; }
    await loadPostDetail(postId); await loadPosts();
  });
}

async function submitPost(event) {
  event.preventDefault(); if (!db || !user) return showAuth("signup");
  const button = event.submitter; button.disabled = true;
  const payload = { community_id: $("#post-community").value, author_id: user.id, title: $("#post-title").value.trim(), body: $("#post-body").value.trim() };
  const { error } = await db.from("posts").insert(payload);
  button.disabled = false;
  if (error) { setError($("#post-error"), error.message); return; }
  $("#post-dialog").close(); $("#post-form").reset(); setError($("#post-error"), ""); activeCommunity = null; await loadPosts(); notify("Your post is live on campus ✦");
}

function openCommunityCreator() {
  if (!user) {
    showAuth("signup");
    notify("Sign in with your VIT Bhopal email to create a community.");
    return;
  }
  $("#create-community-form").reset();
  setError($("#create-community-error"), "");
  $("#new-community-slug").textContent = "your-community";
  $("#create-community-dialog").showModal();
}

async function submitCommunity(event) {
  event.preventDefault();
  if (!user) return showAuth("signup");
  if (!db) {
    setError($("#create-community-error"), "Community creation needs the connected Supabase project.");
    return;
  }
  const name = $("#new-community-name").value.trim();
  const description = $("#new-community-description").value.trim();
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32).replace(/-$/g, "");
  if (name.length < 2 || slug.length < 2) {
    setError($("#create-community-error"), "Use a name that creates a community address with at least 2 letters or numbers.");
    return;
  }
  const button = $("#create-community-form button[type=submit]");
  button.disabled = true;
  setError($("#create-community-error"), "");
  const { error } = await db.from("communities").insert({ slug, name, description, accent: "mint", created_by: user.id });
  button.disabled = false;
  if (error) {
    setError($("#create-community-error"), error.code === "23505" ? "That community name is already in use. Try a different name." : `Could not create community: ${error.message}`);
    return;
  }
  $("#create-community-dialog").close();
  await loadCommunities();
  const created = communities.find((community) => community.slug === slug);
  activeCommunity = created?.id || null;
  $("#feed-title").textContent = created?.name || "Your feed";
  await loadPosts();
  notify("Community created. Your campus can join in!");
}

async function submitAuth(event) {
  event.preventDefault(); if (!db) { notify("Add your Supabase URL and public key to config.js first."); return; }
  const email = $("#auth-email").value.trim(); const password = $("#auth-password").value; const signup = authMode === "signup";
  if (!VIT_EMAIL.test(email)) { setError($("#auth-error"), "Use your VIT Bhopal email ending in @vitbhopal.ac.in."); return; }
  const button = $("#auth-submit"); button.disabled = true; setError($("#auth-error"), "");
  let result;
  if (signup) {
    const name = $("#display-name").value.trim();
    if (name.length < 2) { button.disabled = false; setError($("#auth-error"), "Choose a display name with at least 2 characters."); return; }
    result = await db.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: location.origin } });
  } else {
    result = await db.auth.signInWithPassword({ email, password });
  }
  button.disabled = false;
  if (result.error) { setError($("#auth-error"), result.error.message); return; }
  if (signup && !result.data.session) {
    $("#auth-dialog").close(); notify("Check your VIT inbox and confirm your email to finish signing up."); return;
  }
  user = result.data.user; renderAccount(); $("#auth-dialog").close(); await loadPosts(); notify(signup ? "Welcome to VITverse ✦" : "You’re signed in.");
}

async function vote(postId, value) {
  if (!user) return showAuth();
  const { data: current } = await db.from("votes").select("value").eq("post_id", postId).eq("user_id", user.id).maybeSingle();
  let result;
  if (current?.value === value) result = await db.from("votes").delete().eq("post_id", postId).eq("user_id", user.id);
  else result = await db.from("votes").upsert({ post_id: postId, user_id: user.id, value }, { onConflict: "user_id,post_id" });
  if (result.error) notify(`Vote not saved: ${result.error.message}`); else await loadPosts();
}

async function reportPost(postId) {
  if (!user) return showAuth();
  const reason = window.prompt("Report this post. Enter spam, harassment, private_information, or other:", "other");
  if (!reason) return;
  const allowed = ["spam", "harassment", "private_information", "other"];
  if (!allowed.includes(reason.trim().toLowerCase())) { notify("Choose spam, harassment, private_information, or other."); return; }
  const { error } = await db.from("reports").insert({ post_id: postId, reporter_id: user.id, reason: reason.trim().toLowerCase() });
  if (error?.code === "23505") notify("You’ve already reported this post."); else if (error) notify(`Report not sent: ${error.message}`); else notify("Report sent. Thank you for looking out for the community.");
}

async function handleListClick(event) {
  const communityButton = event.target.closest("[data-community]");
  if (communityButton) { activeCommunity = communityButton.dataset.community; const c = communityById(activeCommunity); $("#feed-title").textContent = c?.name || "Your feed"; await loadPosts(); return; }
  const postOpen = event.target.closest("[data-open-post]"); if (postOpen) { await loadPostDetail(postOpen.dataset.openPost); return; }
  const voteButton = event.target.closest("[data-vote]");
  if (voteButton) { const card = voteButton.closest("[data-post]"); await vote(card.dataset.post, Number(voteButton.dataset.vote)); return; }
  const reportButton = event.target.closest("[data-report]"); if (reportButton) { await reportPost(reportButton.dataset.report); return; }
  const shareButton = event.target.closest("[data-share]"); if (shareButton) {
    const url = new URL(location.href); url.hash = `post-${shareButton.dataset.share}`;
    try { await navigator.clipboard.writeText(url.href); notify("Post link copied."); } catch { notify(url.href); }
  }
}

function wireUI() {
  $("#open-auth").addEventListener("click", () => showAuth("signin"));
  $("#welcome-join").addEventListener("click", () => user ? (activeCommunity = null, loadPosts()) : showAuth("signup"));
  $("#auth-switch").addEventListener("click", () => showAuth(authMode === "signup" ? "signin" : "signup"));
  $("#auth-form").addEventListener("submit", submitAuth);
  $("#user-avatar").addEventListener("click", async () => { if (confirm("Sign out of VITverse?")) { await db.auth.signOut(); user = null; renderAccount(); await loadPosts(); notify("Signed out."); } });
  $("#composer-open").addEventListener("click", () => user ? $("#post-dialog").showModal() : showAuth("signup"));
  $("#composer-open-icon").addEventListener("click", () => user ? $("#post-dialog").showModal() : showAuth("signup"));
  $("#composer-community").addEventListener("click", () => { if (!user) return showAuth("signup"); $("#post-dialog").showModal(); });
  $("#empty-create").addEventListener("click", () => user ? $("#post-dialog").showModal() : showAuth("signup"));
  $("#post-form").addEventListener("submit", submitPost);
  $("#post-list").addEventListener("click", handleListClick);
  $("#detail-content").addEventListener("click", handleListClick);
  $("#trending-communities").addEventListener("click", handleListClick);
  $("#community-list").addEventListener("click", handleListClick);
  $("#all-communities").addEventListener("click", async (event) => { if (event.target.closest("[data-community]")) { await handleListClick(event); $("#community-dialog").close(); } });
  $("#browse-communities").addEventListener("click", () => $("#community-dialog").showModal());
  ["#create-community", "#create-community-banner", "#create-community-rail", "#create-community-from-browser"].forEach((selector) => $(selector).addEventListener("click", (event) => {
    event.preventDefault();
    if ($("#community-dialog").open) $("#community-dialog").close();
    openCommunityCreator();
  }));
  $("#create-community-form").addEventListener("submit", submitCommunity);
  $("#new-community-name").addEventListener("input", (event) => {
    const slug = event.target.value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32).replace(/-$/g, "");
    $("#new-community-slug").textContent = slug || "your-community";
  });
  $("#search").addEventListener("input", () => { clearTimeout(window.searchDebounce); window.searchDebounce = setTimeout(loadPosts, 300); });
  all("[data-sort]").forEach((button) => button.addEventListener("click", async () => {
    currentFeed = button.dataset.sort; all("[data-sort]").forEach((item) => item.classList.toggle("selected", item === button));
    if (currentFeed === "latest") $("#feed-title").textContent = activeCommunity ? communityById(activeCommunity)?.name || "Latest posts" : "Latest posts";
    else if (currentFeed === "top") $("#feed-title").textContent = activeCommunity ? communityById(activeCommunity)?.name || "Top posts" : "Top posts";
    else $("#feed-title").textContent = activeCommunity ? communityById(activeCommunity)?.name || "Your feed" : "Your feed";
    await loadPosts();
  }));
  all("[data-feed]").forEach((button) => button.addEventListener("click", async () => {
    activeCommunity = null; currentFeed = button.dataset.feed === "home" ? "home" : button.dataset.feed;
    all("[data-feed]").forEach((item) => item.classList.toggle("active", item === button));
    all("[data-sort]").forEach((item) => item.classList.toggle("selected", item.dataset.sort === (currentFeed === "home" ? "home" : currentFeed)));
    $("#feed-title").textContent = currentFeed === "top" ? "Top posts" : currentFeed === "latest" ? "Latest posts" : "Your feed"; await loadPosts();
  }));
  if (localStorage.getItem("vitverse-dark") !== "0") document.body.classList.add("dark");
}

async function start() {
  wireUI(); await loadCommunities();
  if (!db) { renderAccount(); await loadPosts(); return; }
  const { data } = await db.auth.getSession(); user = data.session?.user || null; renderAccount();
  db.auth.onAuthStateChange((_event, session) => { user = session?.user || null; renderAccount(); loadPosts(); });
  await loadPosts();
}

start().catch((error) => { console.error(error); notify("VITverse had a hiccup. Refresh and try again."); });
