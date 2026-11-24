"""Inline NetworkX traversal of graphify-out/graph.json (CLI fallback).
Usage: python graph-traverse.py query "<question>"
       python graph-traverse.py path "<A>" "<B>"
       python graph-traverse.py explain "<concept>"
"""
import json, sys, re
from pathlib import Path
from collections import deque, defaultdict

ROOT = Path(__file__).resolve().parent
G = json.loads((ROOT / 'graphify-out' / 'graph.json').read_text(encoding='utf-8'))
nodes = {n['id']: n for n in G['nodes']}
links = G.get('links', G.get('edges', []))

adj = defaultdict(list)
for l in links:
    s, t = l.get('source'), l.get('target')
    if s in nodes and t in nodes:
        adj[s].append(t)
        adj[t].append(s)

def norm(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())

def find_nodes(q):
    words = [norm(w) for w in q.lower().split() if norm(w)]
    out = []
    for nid, n in nodes.items():
        hay = ' '.join([nid, n.get('label',''), n.get('norm_label',''),
                        n.get('source_file',''), n.get('community_name','')]).lower()
        # match if any query word present somewhere in the haystack
        if words and any(w in hay for w in words):
            out.append(nid)
    return out

def describe(nid):
    n = nodes[nid]
    parts = [f"{nid}  (label={n.get('label')!r}, file={n.get('source_file')}, loc={n.get('source_location')}, comm={n.get('community_name')})"]
    return ' | '.join(parts)

def bfs(seed, max_depth=2, limit=60):
    seen = {seed: 0}
    dq = deque([seed])
    order = []
    while dq:
        u = dq.popleft()
        order.append(u)
        if seen[u] >= max_depth:
            continue
        for v in adj[u]:
            if v not in seen:
                seen[v] = seen[u] + 1
                dq.append(v)
                if len(order) >= limit:
                    break
        if len(order) >= limit:
            break
    return order, seen

def cmd_query(question):
    print(f"== Graph query: {question} ==")
    seeds = find_nodes(question)
    if not seeds:
        print("No graph nodes matched the question terms.")
        print("Tip: try broader terms like 'billing', 'invoice', 'payment', 'pharmacy', 'dispense'.")
        return
    print(f"Seed nodes ({len(seeds)}):")
    for s in seeds[:20]:
        print("  *", describe(s))
    if len(seeds) > 20:
        print(f"  ... and {len(seeds)-20} more")
    print()
    # BFS from all seeds, union
    seen = {}
    dq = deque()
    for s in seeds:
        seen[s] = 0
        dq.append(s)
    order = []
    while dq and len(order) < 80:
        u = dq.popleft()
        order.append(u)
        if seen[u] >= 2:
            continue
        for v in adj[u]:
            if v not in seen:
                seen[v] = seen[u] + 1
                dq.append(v)
    print(f"Reachable subgraph within 2 hops ({len(order)} nodes):")
    for n in order:
        print("  *", describe(n))

def cmd_path(a, b):
    sa = find_nodes(a)
    sb = find_nodes(b)
    if not sa or not sb:
        print("Could not find both endpoints.")
        print("A matches:", [describe(s) for s in sa[:5]])
        print("B matches:", [describe(s) for s in sb[:5]])
        return
    # shortest path from any A to any B
    best = None
    for s in sa:
        for t in sb:
            # BFS
            prev = {s: None}
            dq = deque([s])
            found = False
            while dq and not found:
                u = dq.popleft()
                if u == t:
                    found = True
                    break
                for v in adj[u]:
                    if v not in prev:
                        prev[v] = u
                        dq.append(v)
            if found:
                path = []
                cur = t
                while cur is not None:
                    path.append(cur)
                    cur = prev[cur]
                path.reverse()
                if best is None or len(path) < len(best):
                    best = path
    if best:
        print(f"Shortest path ({a} -> {b}):")
        for i, n in enumerate(best):
            arrow = " --> " if i < len(best)-1 else ""
            print(f"  {describe(n)}{arrow}")
    else:
        print(f"No path between '{a}' and '{b}' in the graph.")

def edges_for(nids, limit=200):
    nids = set(nids)
    out = []
    for l in links:
        s, t = l.get('source'), l.get('target')
        if s in nids or t in nids:
            out.append(l)
    return out[:limit]

def cmd_edges(q):
    seeds = find_nodes(q)
    if not seeds:
        print("No nodes matched.")
        return
    es = edges_for(seeds)
    print(f"== Edges touching '{q}' ({len(es)} of {len(links)} total) ==")
    for l in es:
        s, t = l.get('source'), l.get('target')
        sl = nodes.get(s, {}).get('label', s)
        tl = nodes.get(t, {}).get('label', t)
        kind = l.get('relation', l.get('kind', l.get('label', '?')))
        conf = l.get('confidence', '')
        print(f"  {sl} --[{kind}{f' c={conf}' if conf else ''}]--> {tl}")

def cmd_explain(concept):
    seeds = find_nodes(concept)
    if not seeds:
        print(f"No graph nodes matched '{concept}'.")
        return
    print(f"== Explain: {concept} ==")
    for s in seeds[:10]:
        n = nodes[s]
        print("  *", describe(s))
        # show immediate neighbors with edge labels
        for v in adj[s]:
            print(f"      - connects to {describe(v)}")

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python graph-traverse.py query|path|explain ...")
        sys.exit(1)
    cmd = sys.argv[1]
    if cmd == 'query' and len(sys.argv) >= 3:
        cmd_query(sys.argv[2])
    elif cmd == 'path' and len(sys.argv) >= 4:
        cmd_path(sys.argv[2], sys.argv[3])
    elif cmd == 'edges' and len(sys.argv) >= 3:
        cmd_edges(sys.argv[2])
    elif cmd == 'explain' and len(sys.argv) >= 3:
        cmd_explain(sys.argv[2])
    else:
        print("Usage: python graph-traverse.py query|path|explain ...")
