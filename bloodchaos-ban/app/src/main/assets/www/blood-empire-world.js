/* BLOOD EMPIRE visual shell only. The optional ambient layer was retired: no sound toggle, canvas, timer or particle loop. */
(()=>{'use strict';
 if(window.__BLOOD_EMPIRE_WORLD__)return;
 window.__BLOOD_EMPIRE_WORLD__=true;
 document.body.classList.add('bc-visual-rebirth','be-world-ready');
 document.getElementById('beSoundToggle')?.remove();
 document.getElementById('beWorldCanvas')?.remove();
 document.getElementById('snow')?.remove();
 document.querySelectorAll('.aurora').forEach(node=>node.remove());
 window.BloodEmpireWorld={setSound(){},get soundEnabled(){return false},pause(){},resume(){}};
})();