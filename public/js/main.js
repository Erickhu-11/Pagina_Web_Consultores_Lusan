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

  /* --- Contact form validation & submit --- */
  const contactForm = document.querySelector('.contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const captchaInput = contactForm.querySelector('.captcha-answer');
      if (captchaInput) {
        const expected = parseInt(captchaInput.dataset.expected);
        const given = parseInt(captchaInput.value);
        if (given !== expected) {
          alert('La suma ingresada no es correcta. Por favor verifique.');
          return;
        }
      }

      const consent = contactForm.querySelector('.consent-checkbox');
      if (consent && !consent.checked) {
        alert('Debe autorizar el uso de sus datos para continuar.');
        return;
      }

      const nombre = contactForm.querySelector('#nombre').value.trim();
      const email = contactForm.querySelector('#email').value.trim();
      const mensaje = contactForm.querySelector('#mensaje').value.trim();

      if (!nombre || !email || !mensaje) {
        alert('Por favor complete todos los campos.');
        return;
      }

      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre, email, mensaje })
        });
        const data = await res.json();
        alert(data.message || data.error || 'Error al enviar el mensaje.');
        if (res.ok) contactForm.reset();
      } catch {
        alert('Error al enviar el mensaje. Por favor intente de nuevo.');
      }
    });

    /* Generate random captcha numbers */
    const captchaEl = contactForm.querySelector('.captcha-question');
    const captchaInput = contactForm.querySelector('.captcha-answer');
    if (captchaEl && captchaInput) {
      const a = Math.floor(Math.random() * 50) + 1;
      const b = Math.floor(Math.random() * 20) + 1;
      captchaEl.textContent = `Por favor sumar: ${a}+${b}=`;
      captchaInput.dataset.expected = a + b;
    }
  }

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

  /* --- Service card highlights --- */
  const cards = document.querySelectorAll('.card');
  cards.forEach(card => {
    card.addEventListener('mouseenter', () => {
      cards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
    });
  });

});
