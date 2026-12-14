/* Saeed Media Hub: independent hero showcase controller */
(() => {
    "use strict";

    function initHeroShowcase() {
        const panel = document.querySelector(".hero-dashboard");
        const slides = Array.from(document.querySelectorAll("[data-showcase-slide]"));
        const dots = Array.from(document.querySelectorAll("[data-showcase-go]"));
        const count = document.getElementById("showcase-count");
        const previous = document.getElementById("showcase-prev");
        const next = document.getElementById("showcase-next");

        if (!panel || slides.length < 2) return;

        let activeIndex = 0;
        let timer = null;
        let mouseIsOver = false;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

        function render(index) {
            activeIndex = (index + slides.length) % slides.length;

            slides.forEach((slide, i) => {
                const active = i === activeIndex;
                slide.classList.toggle("active", active);
                slide.setAttribute("aria-hidden", String(!active));
                slide.inert = !active;
            });

            dots.forEach((dot, i) => {
                const active = i === activeIndex;
                dot.classList.toggle("active", active);
                dot.setAttribute("aria-pressed", String(active));
            });

            if (count) {
                count.textContent = String(activeIndex + 1).padStart(2, "0") +
                    " / " + String(slides.length).padStart(2, "0");
            }
        }

        function stop() {
            if (timer !== null) window.clearTimeout(timer);
            timer = null;
        }

        function schedule() {
            stop();
            if (document.hidden || mouseIsOver || reducedMotion.matches) return;

            timer = window.setTimeout(() => {
                render(activeIndex + 1);
                schedule();
            }, 5000);
        }

        function goTo(index) {
            render(index);
            schedule();
        }

        dots.forEach((dot) => {
            dot.addEventListener("click", () => {
                const target = Number(dot.getAttribute("data-showcase-go"));
                if (Number.isInteger(target)) goTo(target);
            });
        });

        if (previous) previous.addEventListener("click", () => goTo(activeIndex - 1));
        if (next) next.addEventListener("click", () => goTo(activeIndex + 1));

        panel.addEventListener("pointerenter", (event) => {
            if (event.pointerType !== "mouse") return;
            mouseIsOver = true;
            stop();
        });

        panel.addEventListener("pointerleave", (event) => {
            if (event.pointerType !== "mouse") return;
            mouseIsOver = false;
            schedule();
        });

        document.addEventListener("visibilitychange", schedule);
        if (typeof reducedMotion.addEventListener === "function") {
            reducedMotion.addEventListener("change", schedule);
        }

        render(0);
        schedule();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initHeroShowcase, { once: true });
    } else {
        initHeroShowcase();
    }
})();
