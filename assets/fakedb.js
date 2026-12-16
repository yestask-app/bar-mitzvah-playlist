/*
 * Fausse base de données (remplace Supabase en attendant la vraie).
 * Tout est gardé dans le navigateur de chaque visiteur (localStorage).
 * Pour brancher la vraie base plus tard : remettre le client Supabase dans
 * assets/index-local.js (chercher "window.__fakeSupabase") et retirer ce fichier.
 *
 * Compte admin de test (seulement pour cette fausse base) :
 *   email : admin@barmitzvah.test
 *   mot de passe : NOgsO7RpAKTS
 */
(function () {
  var KEY = "bm_fakedb_v2";
  var SESSION_KEY = "bm_fakedb_session";
  var ADMIN = "1932f6ef-58ed-4287-9185-4f35b6dd51b0";
  var WILSON = "7c2b9e41-3d5a-4f8e-9a61-2b7e4c9d1f03";
  var LEGOAT = "a4e8d2c6-91b7-4c3f-8e25-6d0f3b7a9c18";

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
  }

  function seed() {
    var t0 = Date.parse("2026-12-10T18:00:00Z");
    var list = [
      ["Parle moi", "Favé,SDM", ADMIN],
      ["Mode Avion", "Favé", ADMIN],
      ["Love You", "Nono la Grinta", ADMIN],
      ["Paris", "Nono la Grinta", ADMIN],
      ["Flying Bleue", "La Fouine,L2B", ADMIN],
      ["da da da da da", "ok sa pace cette fois ci", LEGOAT, "https://youtu.be/FZOLzK0qXiw?si=b9WExdUmqdTjKLOE"],
      ["Canon", "Lamano 1.9", WILSON],
      ["Barcola", "La Hasba22", WILSON],
      ["Matuidi Charo (PSG)", "Niska", WILSON],
      ["Paris", "Nono la grinta", WILSON],
      ["René caovilla", "Gambi", WILSON],
      ["Pilé", "Mauvais Djo", WILSON],
      ["Mon bébé", "Rnboi", WILSON],
      ["La vie qu’on mène", "Ninho", WILSON],
      ["Résaux", "Niska", ADMIN],
      ["serrure#5", "La Rvfleuze", ADMIN],
      ["Die", "Gazo", ADMIN],
      ["Rappel", "Gazo", ADMIN]
    ];
    function prof(id, name, admin, avatar) {
      return { id: id, display_name: name, avatar_url: avatar || null, is_admin: !!admin,
        banned_until: null, ban_permanent: false, ban_reason: null, created_at: new Date(t0).toISOString() };
    }
    return {
      users: [{ id: ADMIN, email: "admin@barmitzvah.test", password_hash: "2e674053e2240fe50c8dd2539dd02a61543955be3a7e33f8a72c83d17001f1cf",
        user_metadata: { display_name: "Admin" }, created_at: new Date(t0).toISOString() }],
      profiles: [
        prof(ADMIN, "Admin", true, new URL("assets/admin-avatar.jpg", document.baseURI).href),
        prof(WILSON, "Wilson"),
        prof(LEGOAT, "LEGOAT")
      ],
      songs: list.map(function (s, i) {
        return { id: uuid(), title: s[0], artist: s[1], message: s[3] || null, user_id: s[2],
          status: "approved", created_at: new Date(t0 + i * 3600000).toISOString() };
      }),
      files: {}
    };
  }

  var db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
  if (!db || !db.songs) db = seed();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  save();

  function sessionUserId() { try { return localStorage.getItem(SESSION_KEY); } catch (e) { return null; } }
  function setSessionUserId(id) { try { id ? localStorage.setItem(SESSION_KEY, id) : localStorage.removeItem(SESSION_KEY); } catch (e) {} }
  function publicUser(u) {
    return u ? { id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
      user_metadata: u.user_metadata || {}, app_metadata: { provider: "email" }, created_at: u.created_at } : null;
  }
  function currentUser() {
    var id = sessionUserId();
    return publicUser(db.users.find(function (u) { return u.id === id; }));
  }
  function currentSession() {
    var u = currentUser();
    return u ? { access_token: "local", token_type: "bearer", expires_in: 3600, user: u } : null;
  }
  function profileOf(id) { return db.profiles.find(function (p) { return p.id === id; }) || null; }
  function isAdmin() { var u = currentUser(); var p = u && profileOf(u.id); return !!(p && p.is_admin); }

  function hash(pw) {
    var data = new TextEncoder().encode("bm-salt:" + pw);
    return crypto.subtle.digest("SHA-256", data).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    });
  }

  function wait(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 120 + Math.random() * 180); }); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function err(msg) { return { message: msg, code: "local", details: null, hint: null }; }

  var listeners = [];
  function emit(evt) {
    var s = currentSession();
    listeners.slice().forEach(function (cb) { try { cb(evt, s); } catch (e) { console.error(e); } });
  }

  // ---------- Requêtes sur les tables ----------
  function parseSelect(str) {
    var cols = [], joins = [], depth = 0, cur = "";
    (str || "*").split("").forEach(function (ch) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { cols.push(cur.trim()); cur = ""; } else cur += ch;
    });
    if (cur.trim()) cols.push(cur.trim());
    var plain = [];
    cols.forEach(function (c) {
      var m = c.match(/^(\w+)\((.*)\)$/);
      if (m) joins.push({ table: m[1], cols: m[2].split(",").map(function (x) { return x.trim(); }) });
      else plain.push(c);
    });
    return { cols: plain, joins: joins };
  }

  function project(row, sel) {
    var out = {};
    if (sel.cols.indexOf("*") >= 0) out = clone(row);
    else sel.cols.forEach(function (c) { out[c] = row[c] === undefined ? null : clone(row[c]); });
    sel.joins.forEach(function (j) {
      if (j.table === "profiles") {
        var p = profileOf(row.user_id);
        if (!p) { out.profiles = null; return; }
        var o = {};
        j.cols.forEach(function (c) { if (c === "*") Object.assign(o, clone(p)); else o[c] = p[c] === undefined ? null : p[c]; });
        out.profiles = o;
      }
    });
    return out;
  }

  function Query(table) {
    this.table = table; this.op = "select"; this.sel = parseSelect("*");
    this.filters = []; this.orders = []; this.payload = null; this.singleMode = false; this.wantRows = false;
  }
  Query.prototype.select = function (s) { if (this.op === "select") this.sel = parseSelect(s); else this.wantRows = true; if (s) this.sel = parseSelect(s); return this; };
  Query.prototype.insert = function (v) { this.op = "insert"; this.payload = v; return this; };
  Query.prototype.update = function (v) { this.op = "update"; this.payload = v; return this; };
  Query.prototype.upsert = function (v) { this.op = "upsert"; this.payload = v; return this; };
  Query.prototype.delete = function () { this.op = "delete"; return this; };
  Query.prototype.eq = function (c, v) { this.filters.push(function (r) { return r[c] === v; }); return this; };
  Query.prototype.neq = function (c, v) { this.filters.push(function (r) { return r[c] !== v; }); return this; };
  Query.prototype.in = function (c, vs) { this.filters.push(function (r) { return vs.indexOf(r[c]) >= 0; }); return this; };
  Query.prototype.is = function (c, v) { this.filters.push(function (r) { return (r[c] === undefined ? null : r[c]) === v; }); return this; };
  Query.prototype.order = function (c, o) { this.orders.push({ c: c, asc: !o || o.ascending !== false, nullsFirst: o && o.nullsFirst }); return this; };
  Query.prototype.limit = function (n) { this.lim = n; return this; };
  Query.prototype.maybeSingle = function () { this.singleMode = "maybe"; return this; };
  Query.prototype.single = function () { this.singleMode = "one"; return this; };
  Query.prototype.then = function (res, rej) { return wait(null).then(this.run.bind(this)).then(res, rej); };
  Query.prototype.catch = function (rej) { return this.then(null, rej); };

  Query.prototype.rows = function () {
    var self = this;
    var rows = (db[this.table] || []).filter(function (r) { return self.filters.every(function (f) { return f(r); }); });
    return rows;
  };

  Query.prototype.run = function () {
    var t = this.table, me = currentUser(), self = this;
    if (!db[t]) return { data: null, error: err("relation \"" + t + "\" does not exist"), status: 404 };

    if (this.op === "select") {
      var rows = this.rows().slice();
      this.orders.slice().reverse().forEach(function (o) {
        rows.sort(function (a, b) {
          var x = a[o.c], y = b[o.c];
          if (x == null && y == null) return 0;
          if (x == null) return o.nullsFirst ? -1 : 1;
          if (y == null) return o.nullsFirst ? 1 : -1;
          var r = typeof x === "string" ? x.localeCompare(y, "fr") : x < y ? -1 : x > y ? 1 : 0;
          return o.asc ? r : -r;
        });
      });
      if (this.lim) rows = rows.slice(0, this.lim);
      var data = rows.map(function (r) { return project(r, self.sel); });
      if (this.singleMode) {
        if (data.length > 1) return { data: null, error: err("multiple rows"), status: 406 };
        if (!data.length && this.singleMode === "one") return { data: null, error: err("no rows"), status: 406 };
        return { data: data[0] || null, error: null, status: 200 };
      }
      return { data: data, error: null, status: 200, count: data.length };
    }

    if (!me) return { data: null, error: err("not authenticated"), status: 401 };

    if (this.op === "insert" || this.op === "upsert") {
      var items = Array.isArray(this.payload) ? this.payload : [this.payload];
      var created = items.map(function (it) {
        var row = Object.assign({}, it);
        if (t === "songs") {
          row = Object.assign({ id: uuid(), artist: null, message: null, user_id: me.id,
            status: "pending", created_at: new Date().toISOString() }, row);
          if (!isAdmin()) { row.status = "pending"; row.user_id = me.id; }
        } else if (!row.id) row.id = uuid();
        db[t].push(row);
        return row;
      });
      save();
      return { data: this.wantRows ? created.map(function (r) { return project(r, self.sel); }) : null, error: null, status: 201 };
    }

    var targets = this.rows().filter(function (r) {
      if (isAdmin()) return true;
      if (t === "profiles") return r.id === me.id;
      if (t === "songs") return r.user_id === me.id;
      return false;
    });

    if (this.op === "update") {
      var patch = Object.assign({}, this.payload);
      if (!isAdmin()) { delete patch.is_admin; delete patch.banned_until; delete patch.ban_permanent; delete patch.status; }
      targets.forEach(function (r) { Object.assign(r, patch); });
      save();
      return { data: this.wantRows ? targets.map(function (r) { return project(r, self.sel); }) : null, error: null, status: 204 };
    }

    if (this.op === "delete") {
      db[t] = db[t].filter(function (r) { return targets.indexOf(r) < 0; });
      save();
      return { data: null, error: null, status: 204 };
    }
    return { data: null, error: err("unsupported"), status: 400 };
  };

  // ---------- Fonctions admin ----------
  var rpcs = {
    admin_ban_user: function (a) {
      var p = profileOf(a.p_target);
      if (!p) return err("not found");
      p.ban_permanent = a.p_days == null;
      p.banned_until = a.p_days == null ? null : new Date(Date.now() + a.p_days * 864e5).toISOString();
      p.ban_reason = a.p_reason || null;
    },
    admin_unban_user: function (a) {
      var p = profileOf(a.p_target);
      if (!p) return err("not found");
      p.ban_permanent = false; p.banned_until = null; p.ban_reason = null;
    },
    admin_remove_avatar: function (a) {
      var p = profileOf(a.p_target);
      if (!p) return err("not found");
      p.avatar_url = null;
    }
  };

  // ---------- Photos de profil ----------
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var n = 256, c = document.createElement("canvas"), s = Math.max(n / img.width, n / img.height);
        c.width = c.height = n;
        var w = img.width * s, h = img.height * s;
        c.getContext("2d").drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });
  }

  var storage = {
    from: function (bucket) {
      return {
        upload: function (path, file) {
          if (!currentUser()) return wait({ data: null, error: err("not authenticated") });
          return shrink(file).then(function (d) {
            db.files[bucket + "/" + path] = d; save();
            return wait({ data: { path: path }, error: null });
          }, function () { return { data: null, error: err("invalid image") }; });
        },
        getPublicUrl: function (path) {
          return { data: { publicUrl: db.files[bucket + "/" + path] || "" } };
        },
        remove: function (paths) {
          (paths || []).forEach(function (p) { delete db.files[bucket + "/" + p]; });
          save();
          return wait({ data: [], error: null });
        }
      };
    }
  };

  // ---------- Comptes ----------
  var auth = {
    getSession: function () { return Promise.resolve({ data: { session: currentSession() }, error: null }); },
    getUser: function () { return Promise.resolve({ data: { user: currentUser() }, error: null }); },
    onAuthStateChange: function (cb) {
      listeners.push(cb);
      setTimeout(function () { try { cb("INITIAL_SESSION", currentSession()); } catch (e) { console.error(e); } }, 0);
      return { data: { subscription: { id: uuid(), unsubscribe: function () { listeners = listeners.filter(function (l) { return l !== cb; }); } } } };
    },
    signUp: function (o) {
      var email = String(o.email || "").trim().toLowerCase(), pw = String(o.password || "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return wait({ data: { user: null, session: null }, error: err("Unable to validate email address: invalid format") });
      if (pw.length < 6) return wait({ data: { user: null, session: null }, error: err("Password should be at least 6 characters.") });
      if (db.users.some(function (u) { return u.email === email; })) return wait({ data: { user: null, session: null }, error: err("User already registered") });
      var meta = (o.options && o.options.data) || {};
      return hash(pw).then(function (h) {
      var u = { id: uuid(), email: email, password_hash: h, user_metadata: meta, created_at: new Date().toISOString() };
      db.users.push(u);
      db.profiles.push({ id: u.id, display_name: meta.display_name || null, avatar_url: null, is_admin: false,
        banned_until: null, ban_permanent: false, ban_reason: null, created_at: u.created_at });
      save();
      setSessionUserId(u.id);
      return wait(null).then(function () {
        emit("SIGNED_IN");
        return { data: { user: currentUser(), session: currentSession() }, error: null };
      });
      });
    },
    signInWithPassword: function (o) {
      var email = String(o.email || "").trim().toLowerCase();
      return hash(String(o.password || "")).then(function (h) {
        var u = db.users.find(function (x) { return x.email === email && x.password_hash === h; });
        if (!u) return wait({ data: { user: null, session: null }, error: err("Invalid login credentials") });
        setSessionUserId(u.id);
        return wait(null).then(function () {
          emit("SIGNED_IN");
          return { data: { user: currentUser(), session: currentSession() }, error: null };
        });
      });
    },
    signOut: function () {
      setSessionUserId(null);
      return wait(null).then(function () { emit("SIGNED_OUT"); return { error: null }; });
    },
    updateUser: function (o) {
      var id = sessionUserId(), u = db.users.find(function (x) { return x.id === id; });
      if (!u) return wait({ data: { user: null }, error: err("not authenticated") });
      if (o.password && String(o.password).length < 6) return wait({ data: { user: null }, error: err("Password should be at least 6 characters.") });
      return (o.password ? hash(String(o.password)) : Promise.resolve(null)).then(function (h) {
        if (h) u.password_hash = h;
        if (o.data) u.user_metadata = Object.assign({}, u.user_metadata, o.data);
        save();
        return wait(null).then(function () { emit("USER_UPDATED"); return { data: { user: currentUser() }, error: null }; });
      });
    }
  };

  window.__fakeSupabase = {
    from: function (t) { return new Query(t); },
    rpc: function (name, args) {
      var fn = rpcs[name];
      if (!fn) return wait({ data: null, error: err("function not found") });
      if (!isAdmin()) return wait({ data: null, error: err("permission denied") });
      var e = fn(args || {});
      save();
      return wait({ data: null, error: e || null });
    },
    storage: storage,
    auth: auth
  };
})();
