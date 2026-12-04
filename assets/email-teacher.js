/* Bridgewater YOU - "Email Your Class Leader" box.
 * Shown at the top of the Class Discussion, Seminar Discussion and class portal pages.
 * On a teacher's own page the teacher is filled in already; elsewhere the resident
 * chooses the teacher from a list. Teacher and class names come from the public
 * Teacher Index and Seminar Index tabs (the same feeds the discussion pages use).
 * Messages go to /api/email-teacher; teacher email addresses are never on this page.
 * On phones (720px and narrower) the box starts closed behind one large button.
 */
(function () {
  'use strict';

  var BASE = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRNHz_BHmBirYR9yELC-KnIHbwslG4YC1_7ZgKIf0WIi9lFDlsxqDlrSQkQSm950mwM2ozb50V-E3K6/pub';
  var FEEDS = [BASE + '?gid=2033242745&single=true&output=csv', BASE + '?gid=1130850226&single=true&output=csv'];
  var API = '/api/email-teacher';
  var main = document.querySelector('main');
  if (!main || document.getElementById('ety')) return;

  // ---------- which teacher (and class) this page is about ----------
  var parts = decodeURIComponent(location.pathname).replace(/\.html$/, '').replace(/^\/+|\/+$/g, '').split('/');
  var teacherSlug = '', classSlug = '';
  if ((parts[0] === 'class-discussion' || parts[0] === 'seminar-discussion') && parts[1]) {
    teacherSlug = parts[1]; classSlug = parts[2] || '';
  } else if (parts[0] === 'rick-schuette' || parts[0] === 'rick-class-portal') {
    teacherSlug = 'rick-schuette'; classSlug = parts[1] || '';
  }

  // ---------- helpers (same rules as class-discussion.js) ----------
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false, i, c;
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = ''; rows.push(row); row = [];
      } else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    var head = (rows.shift() || []).map(function (h) { return h.trim(); });
    return rows.map(function (r) {
      var o = {};
      head.forEach(function (h, j) { o[h] = (r[j] || '').trim(); });
      return o;
    });
  }
  function slugify(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function norm(s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function isRetiredClass(teacher, className) {
    return slugify(teacher) === 'betsy-marvin' && norm(className) === "what's the punchline: low- and high-class poetry";
  }
  function displayTitle(title) {
    return norm(title) === 'fundamentals of western art history' ? 'Fundamentals of Art History' : title;
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function field(labelText, control) {
    return el('div', { 'class': 'ety-field' }, [el('label', { 'for': control.id, text: labelText }), control]);
  }

  // ---------- build the box ----------
  var nameIn = el('input', { id: 'ety-name', type: 'text', autocomplete: 'name', placeholder: 'First and last name', required: '' });
  var emailIn = el('input', { id: 'ety-email', type: 'email', autocomplete: 'email', placeholder: 'name@example.com', required: '' });
  var teacherSel = el('select', { id: 'ety-teacher', required: '' }, [el('option', { value: '', text: 'Loading class leaders…' })]);
  var teacherFixed = el('div', { id: 'ety-teacher-fixed', 'class': 'ety-fixed', hidden: '' });
  var classSel = el('select', { id: 'ety-class' }, [el('option', { value: '', text: 'Choose the class…' })]);
  var classFixed = el('div', { id: 'ety-class-fixed', 'class': 'ety-fixed', hidden: '' });
  var msgIn = el('textarea', { id: 'ety-message', placeholder: 'Type your question or note here', required: '', maxlength: '4000' });
  var trap = el('input', { id: 'ety-website', name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' });
  var sendBtn = el('button', { type: 'submit', 'class': 'ety-send', text: 'Send' });
  var status = el('p', { 'class': 'ety-status', role: 'status', 'aria-live': 'polite' });

  var classField = el('div', { 'class': 'ety-field' }, [el('label', { 'for': 'ety-class', text: 'Class' }), classSel, classFixed]);
  var teacherField = el('div', { 'class': 'ety-field' }, [el('label', { 'for': 'ety-teacher', text: 'Class Leader' }), teacherSel, teacherFixed]);
  var form = el('form', { 'class': 'ety-form', novalidate: '' }, [
    el('p', { 'class': 'ety-lead', text: 'Questions about a class? Send a note and your class leader will reply to you directly.' }),
    el('div', { 'class': 'ety-row' }, [field('Your name', nameIn), field('Your email', emailIn), teacherField, classField]),
    el('div', { 'class': 'ety-msgrow' }, [field('Your message', msgIn), sendBtn]),
    el('div', { 'class': 'ety-trap', 'aria-hidden': 'true' }, [el('label', { 'for': 'ety-website', text: 'Website' }), trap]),
    status,
    el('p', { 'class': 'ety-note', text: 'Your class leader’s email address is never shown on this website.' })
  ]);
  var toggle = el('button', { type: 'button', 'class': 'ety-toggle', 'aria-expanded': 'false', 'aria-controls': 'ety-body', text: '✉  Email Your Class Leader' });
  var body = el('div', { id: 'ety-body', 'class': 'ety-body' }, [form]);
  var box = el('section', { id: 'ety', 'class': 'ety', 'aria-labelledby': 'ety-h' }, [
    el('h2', { id: 'ety-h' }, [el('span', { 'class': 'ety-icon', 'aria-hidden': 'true', text: '✉' }), document.createTextNode('Email Your Class Leader')]),
    toggle, body
  ]);
  main.insertBefore(box, main.firstChild);

  toggle.addEventListener('click', function () {
    var open = box.classList.toggle('ety-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.textContent = open ? 'Close' : '✉  Email Your Class Leader';
    if (open) nameIn.focus();
  });

  // ---------- teachers and their classes ----------
  var teachers = {}; // slug -> { name, classes: [title] }
  function fillClasses(t) {
    classSel.textContent = '';
    if (!t) { classSel.appendChild(el('option', { value: '', text: 'Choose your class leader first' })); return; }
    if (t.classes.length !== 1) classSel.appendChild(el('option', { value: '', text: 'Choose the class…' }));
    t.classes.forEach(function (title) {
      var o = el('option', { value: title, text: title });
      if (classSlug && slugify(title) === classSlug) o.selected = true;
      classSel.appendChild(o);
    });
  }

  Promise.all(FEEDS.map(function (u) {
    return fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; });
  })).then(function (texts) {
    texts.forEach(function (t) {
      if (!t || /^\s*<(!doctype|html)/i.test(t)) return;
      parseCSV(t).forEach(function (r) {
        if (!r.Teacher || !r.Class || isRetiredClass(r.Teacher, r.Class)) return;
        var s = slugify(r.Teacher);
        if (!teachers[s]) teachers[s] = { name: r.Teacher, classes: [] };
        var title = displayTitle(r.Class);
        if (teachers[s].classes.indexOf(title) < 0) teachers[s].classes.push(title);
      });
    });
    var mine = teacherSlug && teachers[teacherSlug];
    if (mine) {
      teacherSel.hidden = true;
      teacherSel.removeAttribute('required');
      teacherFixed.hidden = false;
      teacherFixed.textContent = mine.name;
      teacherField.querySelector('label').removeAttribute('for');
      fillClasses(mine);
      // Inside one class's portal the class is known, so it is locked in
      // (shown as plain text) and the student cannot pick a different class.
      if (classSlug && classSel.value) {
        classSel.hidden = true;
        classFixed.hidden = false;
        classFixed.textContent = classSel.value;
        classField.querySelector('label').removeAttribute('for');
      }
    } else {
      teacherSel.textContent = '';
      teacherSel.appendChild(el('option', { value: '', text: 'Choose your class leader…' }));
      Object.keys(teachers).sort(function (a, b) { return teachers[a].name.localeCompare(teachers[b].name); })
        .forEach(function (s) { teacherSel.appendChild(el('option', { value: s, text: teachers[s].name })); });
      fillClasses(null);
    }
  });
  teacherSel.addEventListener('change', function () { fillClasses(teachers[teacherSel.value]); });

  // ---------- send ----------
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = teacherSlug && teachers[teacherSlug] ? teachers[teacherSlug] : teachers[teacherSel.value];
    var payload = {
      teacher: t ? t.name : '',
      className: classSel.value,
      name: nameIn.value.trim(),
      email: emailIn.value.trim(),
      message: msgIn.value.trim(),
      website: trap.value
    };
    box.classList.remove('ety-ok');
    if (!payload.name || !payload.email || !payload.teacher || !payload.message) {
      status.textContent = 'Please fill in your name, your email, the class leader and your message.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      status.textContent = 'Please check your email address. Your class leader needs it to reply to you.';
      emailIn.focus();
      return;
    }
    sendBtn.disabled = true;
    status.textContent = 'Sending…';
    fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.error || 'Your message could not be sent. Please try again later.');
        msgIn.value = '';
        box.classList.add('ety-ok');
        status.textContent = 'Thank you! Your message was sent to ' + payload.teacher + '. The reply will come to ' + payload.email + '.';
      })
      .catch(function (err) { status.textContent = err.message || 'Your message could not be sent. Please try again later.'; })
      .then(function () { sendBtn.disabled = false; });
  });
})();
