/* eslint-disable unicorn/filename-case */
/**
 * Admin UI — inlined HTML + JS. Stored as a string so the Workers bundler
 * doesn't need an HTML loader plugin. Uses plain DOM APIs (`createElement`,
 * `textContent`) to avoid innerHTML-based XSS risk even though the surface
 * is single-user behind Cloudflare Access.
 */
export const ADMIN_HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>assistant-buyer · admin</title>
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<style>
			:root { color-scheme: light dark; --border: #d0d0d0; --muted: #666; --accent: #2a6fdb; }
			* { box-sizing: border-box; }
			body { font: 14px/1.5 system-ui, -apple-system, sans-serif; margin: 0; padding: 2rem; max-width: 64rem; }
			h1 { margin: 0 0 1rem; }
			h2 { margin: 2rem 0 0.5rem; font-size: 1.1rem; }
			section { margin-bottom: 2rem; }
			form { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: flex-end; }
			label { display: flex; flex-direction: column; font-size: 0.85rem; color: var(--muted); }
			input, select { font: inherit; padding: 0.4rem 0.5rem; border: 1px solid var(--border); border-radius: 4px; }
			button { font: inherit; padding: 0.45rem 0.9rem; background: var(--accent); color: white; border: 0; border-radius: 4px; cursor: pointer; }
			button.secondary { background: transparent; color: var(--accent); border: 1px solid var(--border); }
			table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; }
			th, td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--border); font-size: 0.9rem; }
			th { font-weight: 600; color: var(--muted); }
			code { background: #f0f0f0; padding: 0.1em 0.3em; border-radius: 3px; font-size: 0.85em; }
			.muted { color: var(--muted); }
			.pill { display: inline-block; padding: 0.1rem 0.5rem; border-radius: 10px; font-size: 0.75rem; }
			.pill.in_stock { background: #1a7a3a; color: white; }
			.pill.out_of_stock { background: #555; color: white; }
			.pill.unknown { background: #999; color: white; }
			.empty td { padding: 1rem 0.5rem; color: var(--muted); }
		</style>
	</head>
	<body>
		<h1>assistant-buyer · admin</h1>
		<p class="muted">Cards, addresses, and site logins are encrypted at rest with AES-GCM. Only the last 4 digits of a card are shown here.</p>

		<section>
			<h2>Tracked products</h2>
			<form id="product-form">
				<label>Site <select name="site" required><option value="imax">IMAX</option><option value="ticketmaster">Ticketmaster</option></select></label>
				<label>URL <input name="url" type="url" required size="40" placeholder="https://…" /></label>
				<label>Mode <select name="mode"><option value="notify">notify</option><option value="cart">cart</option><option value="auto">auto</option></select></label>
				<label>Priority <select name="priority"><option value="slow">slow</option><option value="hot">hot</option></select></label>
				<label>Interval (s) <input name="intervalSeconds" type="number" min="3" max="3600" placeholder="auto" style="width: 6rem" /></label>
				<label>Profile <select name="profileId" id="profile-select"><option value="">— none —</option></select></label>
				<button type="submit">Add product</button>
			</form>
			<table id="product-table">
				<thead><tr><th>Site</th><th>Title / URL</th><th>Mode</th><th>Priority</th><th>Interval</th><th>State</th><th>Last checked</th><th></th></tr></thead>
				<tbody></tbody>
			</table>
		</section>

		<section>
			<h2>Checkout profiles</h2>
			<form id="profile-form">
				<label>Label <input name="label" required placeholder="Personal / amex / visa" /></label>
				<label>Cardholder name <input name="cardName" placeholder="Jane Doe" /></label>
				<label>Card number <input name="cardNumber" inputmode="numeric" placeholder="4242…" /></label>
				<label>Exp MM <input name="expiryMonth" type="number" min="1" max="12" style="width: 5rem" /></label>
				<label>Exp YYYY <input name="expiryYear" type="number" min="2025" max="2099" style="width: 6rem" /></label>
				<label>CVV <input name="cvv" inputmode="numeric" style="width: 5rem" /></label>
				<button type="submit">Save profile</button>
			</form>
			<table id="profile-table">
				<thead><tr><th>Label</th><th>Card</th><th>Shipping?</th><th>Site logins?</th><th></th></tr></thead>
				<tbody></tbody>
			</table>
			<p class="muted">Shipping address + site logins can be added/updated via <code>PUT /api/profiles/:id/shipping</code> and <code>PUT /api/profiles/:id/credentials</code>.</p>
		</section>

		<script type="module">
			const $ = (q) => document.querySelector(q);

			async function api(method, path, body) {
				const res = await fetch(path, {
					body: body ? JSON.stringify(body) : undefined,
					headers: body ? { 'content-type': 'application/json' } : {},
					method,
				});
				if (res.status === 204) return null;
				const json = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(json.error?.message ?? res.statusText);
				return json.data;
			}

			function clearChildren(node) { while (node.firstChild) node.removeChild(node.firstChild); }

			function el(tag, attrs, children) {
				const node = document.createElement(tag);
				if (attrs) {
					for (const [k, v] of Object.entries(attrs)) {
						if (v === undefined || v === null || v === false) continue;
						if (k === 'className') node.className = String(v);
						else if (k === 'textContent') node.textContent = String(v);
						else node.setAttribute(k, String(v));
					}
				}
				if (children) for (const c of children) if (c !== undefined && c !== null) node.appendChild(c);
				return node;
			}

			function text(value) { return document.createTextNode(String(value ?? '')); }

			function emptyRow(span, message) {
				return el('tr', { className: 'empty' }, [el('td', { colspan: String(span), textContent: message })]);
			}

			async function refresh() {
				const [products, profiles] = await Promise.all([
					api('GET', '/api/products'),
					api('GET', '/api/profiles'),
				]);
				renderProfileSelect(profiles);
				renderProducts(products, profiles);
				renderProfiles(profiles);
			}

			function renderProfileSelect(profiles) {
				const select = $('#profile-select');
				clearChildren(select);
				select.appendChild(el('option', { value: '', textContent: '— none —' }));
				for (const p of profiles) select.appendChild(el('option', { value: p.id, textContent: p.label }));
			}

			function renderProducts(products, profiles) {
				const tbody = $('#product-table tbody');
				clearChildren(tbody);
				if (products.length === 0) { tbody.appendChild(emptyRow(8, 'No products tracked.')); return; }
				const profileLabels = Object.fromEntries(profiles.map((p) => [p.id, p.label]));
				for (const p of products) {
					const link = el('a', { href: p.url, rel: 'noopener', target: '_blank' });
					link.textContent = p.title ?? p.url;
					const titleCell = el('td', {}, [link]);
					if (p.profileId && profileLabels[p.profileId]) {
						titleCell.appendChild(text(' · '));
						titleCell.appendChild(el('span', { className: 'muted', textContent: profileLabels[p.profileId] }));
					}
					const stateCell = el('td', {}, [el('span', { className: \`pill \${p.lastState}\`, textContent: p.lastState })]);
					tbody.appendChild(el('tr', {}, [
						el('td', { textContent: p.site }),
						titleCell,
						el('td', { textContent: p.mode }),
						el('td', { textContent: p.priority }),
						el('td', { textContent: \`\${p.intervalSeconds}s\` }),
						stateCell,
						el('td', { className: 'muted', textContent: p.lastCheckedAt ? new Date(p.lastCheckedAt).toLocaleString() : '—' }),
						el('td', {}, [el('button', { className: 'secondary', 'data-delete': p.id, textContent: 'Delete' })]),
					]));
				}
			}

			function renderProfiles(profiles) {
				const tbody = $('#profile-table tbody');
				clearChildren(tbody);
				if (profiles.length === 0) { tbody.appendChild(emptyRow(5, 'No profiles yet.')); return; }
				for (const p of profiles) {
					const cardCell = el('td');
					if (p.hasCard) cardCell.textContent = \`\${p.cardBrand ?? '?'} •••• \${p.cardLast4 ?? '????'}\`;
					else cardCell.appendChild(el('span', { className: 'muted', textContent: '—' }));
					const yesNo = (flag) => flag ? el('td', { textContent: 'yes' }) : el('td', {}, [el('span', { className: 'muted', textContent: 'no' })]);
					tbody.appendChild(el('tr', {}, [
						el('td', { textContent: p.label }),
						cardCell,
						yesNo(p.hasShippingAddress),
						yesNo(p.hasSiteCredentials),
						el('td', {}, [el('button', { className: 'secondary', 'data-delete-profile': p.id, textContent: 'Delete' })]),
					]));
				}
			}

			document.addEventListener('click', async (e) => {
				const id = e.target.getAttribute?.('data-delete');
				const profileId = e.target.getAttribute?.('data-delete-profile');
				try {
					if (id) { if (!confirm('Delete this product?')) return; await api('DELETE', \`/api/products/\${id}\`); refresh(); }
					if (profileId) { if (!confirm('Delete this profile?')) return; await api('DELETE', \`/api/profiles/\${profileId}\`); refresh(); }
				} catch (err) { alert(err.message); }
			});

			$('#product-form').addEventListener('submit', async (e) => {
				e.preventDefault();
				const form = new FormData(e.target);
				const body = {
					intervalSeconds: form.get('intervalSeconds') ? Number(form.get('intervalSeconds')) : undefined,
					mode: form.get('mode'),
					priority: form.get('priority'),
					profileId: form.get('profileId') || null,
					site: form.get('site'),
					url: form.get('url'),
				};
				try { await api('POST', '/api/products', body); e.target.reset(); refresh(); }
				catch (err) { alert(err.message); }
			});

			$('#profile-form').addEventListener('submit', async (e) => {
				e.preventDefault();
				const form = new FormData(e.target);
				const body = { label: form.get('label') };
				if (form.get('cardNumber')) {
					body.card = {
						cvv: form.get('cvv'),
						expiryMonth: Number(form.get('expiryMonth')),
						expiryYear: Number(form.get('expiryYear')),
						name: form.get('cardName'),
						number: form.get('cardNumber'),
					};
				}
				try { await api('POST', '/api/profiles', body); e.target.reset(); refresh(); }
				catch (err) { alert(err.message); }
			});

			refresh().catch((err) => alert(err.message));
		</script>
	</body>
</html>`;
