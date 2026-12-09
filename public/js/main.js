/* =========================================
   LUSAN - Main JavaScript
   ========================================= */

document.addEventListener('DOMContentLoaded', () => {

  /* --- Enlace al portal SIBö en la barra de navegación --- */
  (function addSiboLink() {
    const links = document.querySelector('.navbar__links');
    if (!links || links.querySelector('a[href="/sibo/"]')) return;
    const li = document.createElement('li');
    li.innerHTML = '<a href="/sibo/">PORTAL SIBö</a>';
    links.appendChild(li);
  })();

  /* --- Active nav link: auto-detect by current URL --- */
  (function setActiveNav() {
    document.querySelectorAll('.navbar__links > li').forEach(li => li.classList.remove('active'));

    const path = window.location.pathname;
    const parts = path.split('/').filter(p => p && p !== '');
    const known = ['nosotros', 'blog', 'servicios', 'skol', 'contactenos'];
    const currentSection = (parts.length > 0 && known.includes(parts[0].toLowerCase()))
      ? parts[0].toLowerCase()
      : 'home';

    document.querySelectorAll('.navbar__links > li').forEach(li => {
      const allAnchors = li.querySelectorAll('a');
      let match = false;

      allAnchors.forEach(a => {
        const href = (a.getAttribute('href') || '').replace(/\.\.\//g, '');
        if (currentSection === 'home') {
          if (href === 'index.html' || href === '') match = true;
        } else {
          if (href.includes(currentSection + '/')) match = true;
        }
      });

      if (match) li.classList.add('active');
    });
  })();

  /* --- Mobile menu toggle --- */
  const menuToggle = document.querySelector('.navbar__toggle');
  const navLinksContainer = document.querySelector('.navbar__links');

  if (menuToggle) {
    menuToggle.addEventListener('click', () => {
      navLinksContainer.classList.toggle('navbar__links--open');
    });
  }

  /* --- Dynamic copyright year --- */
  document.querySelectorAll('.footer__copy').forEach(el => {
    el.innerHTML = el.innerHTML.replace(/\d{4}/, new Date().getFullYear());
  });

  /* --- Formulario de contacto: validación y envío --- */
  const contactForm = document.querySelector('.contact-form');
  if (contactForm) {
    const submitBtn = contactForm.querySelector('.form-submit');
    let status = contactForm.querySelector('.form-status');
    if (!status) {
      status = document.createElement('p');
      status.className = 'form-status';
      status.setAttribute('role', 'status');
      submitBtn.insertAdjacentElement('afterend', status);
    }
    const showStatus = (text, ok) => {
      status.textContent = text;
      status.className = 'form-status ' + (ok ? 'form-status--ok' : 'form-status--error');
    };

    const newCaptcha = () => {
      const captchaEl = contactForm.querySelector('.captcha-question');
      const captchaInput = contactForm.querySelector('.captcha-answer');
      if (!captchaEl || !captchaInput) return;
      const a = Math.floor(Math.random() * 50) + 1;
      const b = Math.floor(Math.random() * 20) + 1;
      captchaEl.textContent = `Por favor sumar: ${a}+${b}=`;
      captchaInput.dataset.expected = a + b;
      captchaInput.value = '';
    };

    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const nombre = contactForm.querySelector('#nombre').value.trim();
      const email = contactForm.querySelector('#email').value.trim();
      const mensaje = contactForm.querySelector('#mensaje').value.trim();
      const website = (contactForm.querySelector('[name="website"]') || {}).value || '';

      if (!nombre || !email || !mensaje) {
        showStatus('Por favor complete nombre, e-mail y mensaje.', false);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showStatus('Por favor ingrese un e-mail válido.', false);
        return;
      }
      const captchaInput = contactForm.querySelector('.captcha-answer');
      if (captchaInput && parseInt(captchaInput.value, 10) !== parseInt(captchaInput.dataset.expected, 10)) {
        showStatus('La suma ingresada no es correcta. Por favor verifique.', false);
        return;
      }
      const consent = contactForm.querySelector('.consent-checkbox');
      if (consent && !consent.checked) {
        showStatus('Debe autorizar el uso de sus datos para continuar.', false);
        return;
      }

      submitBtn.disabled = true;
      const label = submitBtn.textContent;
      submitBtn.textContent = 'Enviando...';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre, email, mensaje, website })
        });
        const data = await res.json();
        if (res.ok) {
          showStatus(data.message || '¡Mensaje enviado!', true);
          contactForm.reset();
          newCaptcha();
        } else {
          showStatus(data.error || 'No se pudo enviar el mensaje.', false);
        }
      } catch {
        showStatus('No se pudo enviar el mensaje. Revise su conexión e intente de nuevo.', false);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = label;
      }
    });

    newCaptcha();
  }

  /* --- Cajas de suscripción al blog (form.js-subscribe) --- */
  document.querySelectorAll('form.js-subscribe').forEach((form) => {
    const msg = form.parentElement.querySelector('.subscribe-box__msg');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button');
      const email = form.querySelector('[name="email"]').value.trim();
      const website = (form.querySelector('[name="website"]') || {}).value || '';
      btn.disabled = true;
      try {
        const res = await fetch('/api/subscribers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, website })
        });
        const data = await res.json();
        msg.textContent = data.message || data.error;
        msg.style.color = res.ok ? '#16a34a' : '#dc2626';
        if (res.ok) form.reset();
      } catch {
        msg.textContent = 'No se pudo completar la suscripción. Intente de nuevo.';
        msg.style.color = '#dc2626';
      }
      msg.hidden = false;
      btn.disabled = false;
    });
  });

  /* --- Skol catalog navigation --- */
  const skolLinks = document.querySelectorAll('.skol-sidebar a');
  const skolPanels = document.querySelectorAll('.skol-panel');

  skolLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = link.dataset.target;

      skolLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');

      skolPanels.forEach(panel => {
        panel.style.display = panel.id === target ? 'block' : 'none';
      });
    });
  });

  /* --- Service card highlights + tooltip que no se sale de la pantalla ---
     (delegado en document para que también funcione con tarjetas creadas por JS, ej. servicios/ver.html) */
  document.addEventListener('mouseover', (e) => {
    const card = e.target.closest && e.target.closest('.card');
    if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return; // solo al entrar a la tarjeta
    document.querySelectorAll('.card.active').forEach(c => c.classList.remove('active'));
    card.classList.add('active');

    const tooltip = card.querySelector('.card__tooltip');
    if (!tooltip) return;
    card.classList.remove('card--tooltip-left', 'card--tooltip-below');
    const margin = 16;
    if (tooltip.getBoundingClientRect().right > window.innerWidth - margin) {
      card.classList.add('card--tooltip-left');
      if (tooltip.getBoundingClientRect().left < margin) {
        card.classList.remove('card--tooltip-left');
        card.classList.add('card--tooltip-below');
      }
    }
  });

});
