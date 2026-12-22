import { unpack } from "./codec.mjs";
const local = location.origin === "http://127.0.0.1:4179";
let client, user;
const main = document.querySelector("main");
export async function load() {
  if (local) {
    const r = await fetch("snapshot.json");
    if (!r.ok) throw Error("尚无本地快照，请运行周更新。");
    return r.json();
  }
  const { url, key } = await import("./config.mjs");
  client = window.supabase.createClient(url, key, {
    auth: { storageKey: "lz-industry-v1" },
  });
  const auth = client.auth;
  const {
    data: { session },
  } = await auth.getSession();
  if (!session) {
    main.innerHTML =
      '<section class="login"><img src="mark.svg" width="50"><h1>全球产业地图</h1><p>使用老赵市场工具箱账号登录<br>本产品需单独开通产业地图权限</p><form><input type="email" placeholder="邮箱" autocomplete="email" required><input type="password" placeholder="密码" autocomplete="current-password" required><button class="primary">登录</button><p></p></form></section>';
    main.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const [email, password] = e.target.elements;
      const { error } = await auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value,
      });
      if (error)
        e.target.querySelector("p").textContent =
          "登录失败，请检查账号和密码。";
      else location.reload();
    };
    return;
  }
  user = session.user.id;
  const logout = document.querySelector("#logout");
  logout.hidden = false;
  logout.onclick = async () => {
    await auth.signOut({ scope: "local" });
    location.reload();
  };
  auth.onAuthStateChange((event, s) => {
    if (!s || s.user.id !== user) location.reload();
  });
  const query = () =>
    client
      .from("industry_snapshots")
      .select("payload")
      .order("week", { ascending: false })
      .order("generated", { ascending: false })
      .limit(1)
      .maybeSingle();
  const { data, error } = await query();
  if (error || !data) throw Error("未开通产业地图、权限已过期或暂无快照。");
  setInterval(async () => {
    const r = await client
      .from("industry_snapshots")
      .select("generated")
      .order("week", { ascending: false })
      .order("generated", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (
      !r.error &&
      (!r.data ||
        Date.parse(r.data.generated) > Date.parse(data.payload.generated))
    )
      location.reload();
  }, 300000);
  return unpack(data.payload);
}
export async function prefs(value) {
  const key = "industry-local-v1";
  if (local) {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    return JSON.parse(localStorage.getItem(key) || "{}");
  }
  const q = client.from("industry_preferences");
  const r = value
    ? await q.upsert({ user_id: user, value })
    : await q.select("value").maybeSingle();
  if (r.error) throw Error("偏好同步失败，请重试");
  return r.data?.value || {};
}
