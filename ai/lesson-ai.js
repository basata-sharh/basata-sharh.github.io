/* ببساطة شرح المنهج — مساعد الدرس
   Loaded only when the student taps the button, so lesson pages cost nothing extra. */
(function () {
  'use strict';

  var FN = 'https://lfxwykvkuydgeivsyrfk.supabase.co/functions/v1/lesson-ai';
  var ANON = 'sb_publishable__Fqdjt2J7saws84gzER7Uw_WJ2F4pnH';
  var SESSION_KEY = 'bs.session.v2';
  var busy = false;
  var lastAnswer = '';

  function token() {
    try {
      var s = JSON.parse(window.localStorage.getItem(SESSION_KEY) || 'null');
      return (s && s.token) ? String(s.token) : '';
    } catch (e) { return ''; }
  }

  function slug() {
    var btn = document.getElementById('ai-open');
    if (btn && btn.dataset && btn.dataset.lesson) return btn.dataset.lesson;
    var m = window.location.pathname.match(/\/lesson\/([a-z0-9-]+)\/?/);
    return m ? m[1] : '';
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- voice ---------- */

  function voices() {
    if (!('speechSynthesis' in window)) return [];
    return window.speechSynthesis.getVoices() || [];
  }

  function arabicVoice() {
    var list = voices().filter(function (v) { return /^ar\b|^ar-/i.test(v.lang); });
    var eg = list.filter(function (v) { return /^ar[-_]?EG/i.test(v.lang); });
    return eg[0] || list[0] || null;
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function speak(text, btn, noteEl) {
    if (!('speechSynthesis' in window)) {
      noteEl.textContent = 'المتصفح ده مش بيدعم القراءة الصوتية. الإجابة مكتوبة تحت وبتقدر تنسخها.';
      return;
    }
    if (btn.getAttribute('data-on') === '1') {
      stopSpeaking();
      btn.setAttribute('data-on', '0');
      btn.textContent = 'اسمع';
      return;
    }
    var v = arabicVoice();
    if (!v) {
      noteEl.textContent = 'مفيش صوت عربي مثبّت على الجهاز ده. تقدر تنزّله من إعدادات الصوت في الموبايل، أو تقرا الإجابة عادي.';
      return;
    }
    noteEl.textContent = '';
    var u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 0.95;
    u.onend = function () { btn.setAttribute('data-on', '0'); btn.textContent = 'اسمع'; };
    u.onerror = function () { btn.setAttribute('data-on', '0'); btn.textContent = 'اسمع'; };
    btn.setAttribute('data-on', '1');
    btn.textContent = 'إيقاف';
    window.speechSynthesis.speak(u);
  }

  /* ---------- panel ---------- */

  function build(panel) {
    panel.innerHTML = '';

    var signedIn = !!token();
    if (!signedIn) {
      var box = el('div', 'ai-msg');
      box.appendChild(el('p', null, 'عشان تسأل المساعد، لازم تدخل بحسابك من الصفحة الرئيسية الأول.'));
      var a = el('a', 'ai-link', 'ادخل من هنا');
      a.href = '/';
      box.appendChild(a);
      panel.appendChild(box);
      return;
    }

    var q = el('label', 'ai-label', 'اكتب اللي مش فاهمه في الدرس ده');
    var ta = el('textarea', 'ai-input');
    ta.rows = 3;
    ta.placeholder = 'مثال: مش فاهم الفرق بين النعت الحقيقي والسببي';
    ta.maxLength = 600;
    q.appendChild(ta);

    var row = el('div', 'ai-row');
    var send = el('button', 'ai-send', 'اسأل');
    send.type = 'button';
    row.appendChild(send);

    var hint = el('p', 'ai-note', 'المساعد بيجاوب من محتوى الدرس ده بس. لو السؤال بره الدرس، هيقولك.');
    panel.appendChild(q);
    panel.appendChild(row);
    panel.appendChild(hint);

    var out = el('div', 'ai-out');
    out.setAttribute('aria-live', 'polite');
    panel.appendChild(out);

    function ask() {
      if (busy) return;
      var text = ta.value.trim();
      if (text.length < 3) {
        hint.textContent = 'اكتب سؤالك الأول، وخليه جملة كاملة.';
        ta.focus();
        return;
      }
      busy = true;
      send.disabled = true;
      send.textContent = 'بيسأل…';
      hint.textContent = '';
      out.innerHTML = '';
      out.appendChild(el('p', 'ai-wait', 'بيفكر في سؤالك…'));

      var xhr = new XMLHttpRequest();
      xhr.open('POST', FN, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('apikey', ANON);
      xhr.setRequestHeader('Authorization', 'Bearer ' + ANON);
      xhr.timeout = 45000;
      xhr.onload = function () {
        busy = false;
        send.disabled = false;
        send.textContent = 'اسأل';
        var data = null;
        try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; }
        out.innerHTML = '';
        if (data && data.answer) {
          showAnswer(data);
        } else {
          var msg = (data && data.message) ? data.message : 'المساعد مش قادر يجاوب دلوقتي. جرّب تاني بعد شوية، والدرس شغال عادي من غيره.';
          out.appendChild(el('p', 'ai-err', msg));
        }
      };
      xhr.onerror = xhr.ontimeout = function () {
        busy = false;
        send.disabled = false;
        send.textContent = 'اسأل';
        out.innerHTML = '';
        out.appendChild(el('p', 'ai-err', 'النت قطع أو السؤال خد وقت طويل. جرّب تاني، والدرس شغال عادي من غيره.'));
      };
      xhr.send(JSON.stringify({ token: token(), lesson: slug(), question: text }));
    }

    function showAnswer(data) {
      lastAnswer = String(data.answer || '');
      var card = el('div', 'ai-answer');
      var p = el('p', 'ai-text');
      p.textContent = lastAnswer;
      card.appendChild(p);

      var bar = el('div', 'ai-bar');
      var listen = el('button', 'ai-btn', 'اسمع');
      listen.type = 'button';
      listen.onclick = function () { speak(lastAnswer, listen, barNote); };
      bar.appendChild(listen);

      var copy = el('button', 'ai-btn', 'انسخ');
      copy.type = 'button';
      copy.onclick = function () {
        var done = function () {
          copy.textContent = 'اتنسخت';
          window.setTimeout(function () { copy.textContent = 'انسخ'; }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(lastAnswer).then(done, function () { fallbackCopy(); });
        } else { fallbackCopy(); }
        function fallbackCopy() {
          var r = document.createRange();
          r.selectNodeContents(p);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
          try { document.execCommand('copy'); done(); } catch (e) {
            barNote.textContent = 'تقدر تحدد الإجابة بإيدك وتنسخها.';
          }
        }
      };
      bar.appendChild(copy);
      card.appendChild(bar);

      var barNote = el('p', 'ai-note');
      card.appendChild(barNote);
      out.appendChild(card);

      if (data.lesson_left != null && data.day_left != null) {
        var left = Math.min(data.lesson_left, data.day_left);
        var word;
        if (left === 0) word = 'ده آخر سؤال ليك النهاردة.';
        else if (left === 1) word = 'فاضل لك سؤال واحد النهاردة.';
        else if (left === 2) word = 'فاضل لك سؤالين النهاردة.';
        else if (left <= 10) word = 'فاضل لك ' + left + ' أسئلة النهاردة.';
        else word = 'فاضل لك ' + left + ' سؤال النهاردة.';
        out.appendChild(el('p', 'ai-note', word));
      }
      p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    send.onclick = ask;
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ask(); }
    });
    window.setTimeout(function () { ta.focus(); }, 60);
  }

  /* ---------- entry ---------- */

  window.__bsAI = function () {
    var btn = document.getElementById('ai-open');
    var panel = document.getElementById('ai-panel');
    if (!btn || !panel) return;
    var open = panel.hasAttribute('hidden');
    if (open) {
      build(panel);
      panel.removeAttribute('hidden');
      btn.setAttribute('aria-expanded', 'true');
      (btn.querySelector('.ai-label') || btn).textContent = 'اقفل المساعد';
    } else {
      stopSpeaking();
      panel.setAttribute('hidden', '');
      btn.setAttribute('aria-expanded', 'false');
      (btn.querySelector('.ai-label') || btn).textContent = 'اسأل عن الدرس';
    }
  };

  // warm the voice list so the first tap on "اسمع" is not slow
  if ('speechSynthesis' in window) {
    voices();
    window.speechSynthesis.onvoiceschanged = function () { voices(); };
  }
})();
