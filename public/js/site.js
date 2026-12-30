'use strict';
(function () {
    var KEY = 'ng-cart.v1';

    function readCart() {
        try {
            var raw = localStorage.getItem(KEY);
            var data = raw ? JSON.parse(raw) : {};
            return data && typeof data === 'object' ? data : {};
        } catch (error) {
            return {};
        }
    }

    function writeCart(cart) {
        try {
            localStorage.setItem(KEY, JSON.stringify(cart));
        } catch (error) {
            /* storage may be blocked; the page still works for this visit */
        }
        paintCount();
    }

    function count(cart) {
        return Object.keys(cart).reduce(function (total, key) {
            return total + (Number(cart[key]) || 0);
        }, 0);
    }

    function paintCount() {
        var cart = readCart();
        document.querySelectorAll('[data-cart-count]').forEach(function (node) {
            node.textContent = String(count(cart));
        });
    }

    function add(slug, name, quantity) {
        var cart = readCart();
        cart[slug] = Math.min(999, (Number(cart[slug]) || 0) + (quantity || 1));
        if (!cart[slug + ':name'] && name) cart[slug + ':name'] = name;
        writeCart(cart);
    }

    function setQuantity(slug, quantity) {
        var cart = readCart();
        if (quantity <= 0) delete cart[slug];
        else cart[slug] = Math.min(999, quantity);
        writeCart(cart);
        renderCart();
    }

    function remove(slug) {
        var cart = readCart();
        delete cart[slug];
        writeCart(cart);
        renderCart();
    }

    function clear() {
        writeCart({});
        renderCart();
    }

    /* ------------------------------------------------------------- menu */

    var toggle = document.querySelector('[data-menu-toggle]');
    var drawer = document.querySelector('[data-drawer]');
    if (toggle && drawer) {
        toggle.addEventListener('click', function () {
            var open = drawer.hasAttribute('hidden');
            if (open) drawer.removeAttribute('hidden');
            else drawer.setAttribute('hidden', '');
            toggle.setAttribute('aria-expanded', String(open));
        });
    }

    /* ---------------------------------------------------------- filters */

    var filterButtons = document.querySelectorAll('[data-filter]');
    var cards = document.querySelectorAll('[data-product-grid] [data-category]');
    filterButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            var value = button.getAttribute('data-filter');
            filterButtons.forEach(function (other) {
                other.classList.toggle('is-on', other === button);
            });
            var shown = 0;
            cards.forEach(function (card) {
                var match = value === 'all' || card.getAttribute('data-category') === value;
                card.style.display = match ? '' : 'none';
                if (match) shown += 1;
            });
            var empty = document.querySelector('[data-empty-filter]');
            if (empty) empty.hidden = shown > 0;
        });
    });

    /* ------------------------------------------------------- add to list */

    var qtyValue = document.querySelector('[data-qty-value]');
    document.querySelectorAll('[data-qty-up]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (qtyValue) qtyValue.textContent = String(Math.min(999, (parseInt(qtyValue.textContent, 10) || 1) + 1));
        });
    });
    document.querySelectorAll('[data-qty-down]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (qtyValue) qtyValue.textContent = String(Math.max(1, (parseInt(qtyValue.textContent, 10) || 1) - 1));
        });
    });

    document.querySelectorAll('[data-add]').forEach(function (button) {
        button.addEventListener('click', function () {
            var slug = button.getAttribute('data-add');
            var name = button.getAttribute('data-name') || '';
            var quantity = button.hasAttribute('data-qty-source') && qtyValue ? parseInt(qtyValue.textContent, 10) || 1 : 1;
            add(slug, name, quantity);
            var original = button.textContent;
            button.textContent = 'Added ✓';
            button.disabled = true;
            setTimeout(function () {
                button.textContent = original;
                button.disabled = false;
            }, 1400);
        });
    });

    /* ------------------------------------------------------------ cart page */

    function renderCart() {
        var list = document.querySelector('[data-cart-list]');
        if (!list) return;
        var cart = readCart();
        var slugs = Object.keys(cart).filter(function (key) {
            return key.indexOf(':name') === -1;
        });
        var empty = document.querySelector('[data-cart-empty]');
        var filled = document.querySelector('[data-cart-filled]');
        if (!slugs.length) {
            if (empty) empty.hidden = false;
            if (filled) filled.hidden = true;
            return;
        }
        if (empty) empty.hidden = true;
        if (filled) filled.hidden = false;
        list.innerHTML = '';
        slugs.forEach(function (slug) {
            var name = cart[slug + ':name'] || slug;
            var quantity = Number(cart[slug]) || 1;
            var li = document.createElement('li');
            li.className = 'ng-cartline';
            li.innerHTML =
                '<span class="ng-cartline-body"><span class="ng-cartline-name"></span><span class="ng-role">Product</span></span>' +
                '<span class="ng-qty"><button type="button" data-less aria-label="Less">−</button><span>' +
                quantity +
                '</span><button type="button" data-more aria-label="More">+</button></span>' +
                '<button type="button" class="ng-remove" data-remove aria-label="Remove">×</button>';
            li.querySelector('.ng-cartline-name').textContent = name;
            li.querySelector('[data-less]').addEventListener('click', function () {
                setQuantity(slug, quantity - 1);
            });
            li.querySelector('[data-more]').addEventListener('click', function () {
                setQuantity(slug, quantity + 1);
            });
            li.querySelector('[data-remove]').addEventListener('click', function () {
                remove(slug);
            });
            list.appendChild(li);
        });
    }

    var clearButton = document.querySelector('[data-cart-clear]');
    if (clearButton) clearButton.addEventListener('click', clear);

    var form = document.querySelector('[data-quote-form]');
    if (form) {
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            var cart = readCart();
            var items = Object.keys(cart)
                .filter(function (key) {
                    return key.indexOf(':name') === -1;
                })
                .map(function (slug) {
                    return { slug: slug, name: cart[slug + ':name'] || slug, quantity: Number(cart[slug]) || 1 };
                });
            var status = document.querySelector('[data-quote-status]');
            var data = new FormData(form);
            var payload = {
                items: items,
                name: data.get('name') || '',
                company: data.get('company') || '',
                email: data.get('email') || '',
                phone: data.get('phone') || '',
                message: data.get('message') || '',
            };
            if (status) status.textContent = 'Sending…';
            fetch('/quote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            })
                .then(function (response) {
                    return response.json().then(function (body) {
                        return { ok: response.ok, body: body };
                    });
                })
                .then(function (result) {
                    if (!result.ok || !result.body.ok) {
                        if (status) status.textContent = (result.body && result.body.error) || 'Could not send. Try again.';
                        return;
                    }
                    clear();
                    form.hidden = true;
                    var done = document.querySelector('[data-quote-done]');
                    var ref = document.querySelector('[data-quote-ref]');
                    if (ref) ref.textContent = result.body.ref;
                    if (done) done.hidden = false;
                })
                .catch(function () {
                    if (status) status.textContent = 'Network error. Try again.';
                });
        });
    }

    paintCount();
    renderCart();
})();

/* tabs block */
document.addEventListener('click', function (event) {
  var button = event.target.closest('.ng-b-tab');
  if (!button) return;
  var tabs = button.closest('.ng-b-tabs');
  if (!tabs) return;
  var index = button.getAttribute('data-tab');
  tabs.querySelectorAll('.ng-b-tab').forEach(function (b) { b.classList.toggle('is-on', b === button); });
  tabs.querySelectorAll('.ng-b-tabpanel').forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-panel') === index); });
});

/* hero slideshow */
(function () {
  var wrap = document.querySelector('.ng-hero-media--slides');
  if (!wrap) return;
  var slides = wrap.querySelectorAll('.ng-slide');
  if (slides.length < 2) return;
  var index = 0;
  setInterval(function () {
    slides[index].classList.remove('is-on');
    index = (index + 1) % slides.length;
    slides[index].classList.add('is-on');
  }, 5200);
})();

/* reveal on scroll */
(function () {
  var items = document.querySelectorAll('.ng-section, .ng-card, .ng-prodcard, .ng-catcard');
  if (!items.length || !('IntersectionObserver' in window)) return;
  items.forEach(function (item) { item.classList.add('ng-reveal'); });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  items.forEach(function (item) { io.observe(item); });
})();
