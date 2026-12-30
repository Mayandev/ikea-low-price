// Keep user input out of requests, referrers and analytics. A short-lived,
// tab-local reference leaves the URL fragment available for AR and anchors.
const fields = ["q", "w", "d", "h", "max", "budget", "picks"];
const key = "furniradar.filters.v1";
type Query = Record<string, string | string[] | undefined>;
type Entry = [string, string];
let recent: Entry[] | undefined;

declare global {
  interface Window {
    incomingFilters?: Entry;
  }
}

// Runs before Next and the analytics tag, including when analytics is disabled.
// A legacy URL has already reached the host once. Remove its private fields
// before navigation or reload. Only explicit plan links carry a shared budget.
export const migrateFilters = `
(function () {
  window.addEventListener('hashchange', function () {
    if (location.hash.indexOf('#plan:') === 0) location.reload();
  });
  var url = new URL(location.href);
  var filters = new URLSearchParams();
  var shared = url.hash.indexOf('#plan:') === 0;
  var plan = new URLSearchParams(shared ? url.hash.slice(6) : '');
  ${JSON.stringify(fields)}.forEach(function (name) {
    var source = plan.has(name) && (name === 'picks' || name === 'budget') ? plan : url.searchParams;
    source.getAll(name).forEach(function (value) { filters.append(name, value); });
    url.searchParams.delete(name);
  });
  if (!filters.toString()) return;
  if (shared) url.hash = '';
  var id = crypto.getRandomValues(new Uint32Array(3)).join('-');
  url.searchParams.set('fr', id);
  window.incomingFilters = [id, filters.toString()];
  history.replaceState(history.state, '', url.href);
})();`;

function entries() {
  if (recent) return recent;
  recent = [];
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (Array.isArray(data))
      recent = data.filter(
        (pair) =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          pair.every((part) => typeof part === "string")
      );
  } catch {}
  if (window.incomingFilters) {
    remember(recent, window.incomingFilters);
    delete window.incomingFilters;
  }
  return recent;
}

function remember(list: Entry[], pair: Entry) {
  list.unshift(pair);
  list.splice(40);
  try {
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Keep in-memory navigation functional when storage is disabled.
  }
}

export function localQuery(values: Record<string, string | undefined>) {
  const query: Record<string, string> = {};
  const filters = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (!value) continue;
    if (fields.includes(name)) filters.set(name, value);
    else query[name] = value;
  }
  const raw = filters.toString();
  if (raw && typeof window !== "undefined") {
    const list = entries();
    const match = list.find((pair) => pair[1] === raw);
    if (match) query.fr = match[0];
    else {
      query.fr = crypto.getRandomValues(new Uint32Array(3)).join("-");
      remember(list, [query.fr, raw]);
    }
  }
  return query;
}

export function readLocal(query: Query): Query {
  if (typeof window === "undefined" || typeof query.fr !== "string")
    return query;
  const local = entries().find(([id]) => id === query.fr);
  if (!local) return query;
  const result = { ...query };
  const params = new URLSearchParams(local[1]);
  for (const name of fields) {
    const values = params.getAll(name);
    if (values.length) result[name] = values.length === 1 ? values[0] : values;
  }
  return result;
}
