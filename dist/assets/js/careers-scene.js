/* Careers: the picker (act 2) glides to a career's act. Without the scene engine (static, no JS)
   the links are plain #career-<id> anchors into the stacked copy. */
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-career-go]');
  const journey = window.TeaSceneJourney;
  if (!link || !journey || document.querySelector('.careers-scene.is-static')) return;
  e.preventDefault();
  journey.nav.glide(journey.scrollAt({ scene: 0, p: +link.dataset.careerGo }), { duration: 1400 });
});
