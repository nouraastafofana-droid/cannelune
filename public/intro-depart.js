// Décide, avant le premier affichage, si l'intro doit jouer. Rien n'est enregistré dans le navigateur.
// Elle joue quand on arrive sur le site ; pas en rechargeant, en revenant d'une page du site, avec une ancre,
// ni avec les animations réduites ou l'économie de données.
(function () {
  try {
    var nav = performance.getEntriesByType('navigation')[0];
    var interne = document.referrer && new URL(document.referrer).origin === location.origin;
    var reseau = navigator.connection;
    if (!nav || nav.type !== 'navigate' || interne || location.hash) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || (reseau && reseau.saveData)) return;
    var racine = document.documentElement;
    racine.classList.add('intro-joue');
    // filet de sécurité : si le reste du code ne démarre pas, le site s'affiche quand même
    setTimeout(function () { racine.classList.remove('intro-joue'); }, 7000);
  } catch (e) { /* pas d'intro */ }
})();
