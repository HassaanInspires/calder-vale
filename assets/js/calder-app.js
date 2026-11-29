/* ==========================================================================
   CALDER & VALE — Interactive Store, Booking Drawer & Motion Controller
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "calder_vale_state_v1";

  function defaultState() {
    return {
      version: 1,
      swatches: [],
      brief: {
        tier: "Full Bespoke",
        garment: "Two-Piece Suit",
        cut: "Soft Savile Shoulder",
        estTotal: 4200,
        leadTime: "10–12 Weeks · 3 Fittings"
      },
      lastBooking: null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed);
    } catch {
      return defaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
    syncSavedUI(state);
  }

  window.CalderStore = {
    getState: loadState,
    toggleSwatch(swatch) {
      const state = loadState();
      const idx = state.swatches.findIndex((s) => s.id === swatch.id);
      if (idx >= 0) {
        state.swatches.splice(idx, 1);
      } else {
        state.swatches.push(swatch);
      }
      saveState(state);
      return state.swatches.some((s) => s.id === swatch.id);
    },
    removeSwatch(id) {
      const state = loadState();
      state.swatches = state.swatches.filter((s) => s.id !== id);
      saveState(state);
    },
    setBrief(brief) {
      const state = loadState();
      state.brief = Object.assign(state.brief, brief);
      saveState(state);
    },
    saveBooking(booking) {
      const state = loadState();
      state.lastBooking = booking;
      saveState(state);
    }
  };

  function syncSavedUI(state) {
    const count = state.swatches.length;
    document.querySelectorAll("[data-swatch-count]").forEach((el) => {
      el.textContent = `Saved Cloths (${count})`;
    });
    document.querySelectorAll("[data-swatch-toggle]").forEach((btn) => {
      const id = btn.getAttribute("data-swatch-id");
      const saved = state.swatches.some((s) => s.id === id);
      btn.setAttribute("aria-pressed", saved ? "true" : "false");
      btn.textContent = saved ? "Saved ✓" : "Save Swatch";
    });
    renderDrawerContext(state);
  }

  function renderDrawerContext(state) {
    const box = document.getElementById("drawerSwatchesList");
    if (!box) return;
    const brief = state.brief;
    const briefHtml = brief
      ? `<div style="padding-bottom:0.85rem; margin-bottom:0.85rem; border-bottom:1px solid var(--rule-light); font-size:0.85rem;">
           <span class="t-eyebrow" style="display:block; margin-bottom:0.25rem;">COMMISSION BRIEF</span>
           <strong>${brief.tier} · ${brief.garment}</strong> · ${brief.cut} — Est. £${Number(brief.estTotal).toLocaleString("en-GB")}
         </div>`
      : "";

    if (!state.swatches.length) {
      box.innerHTML =
        briefHtml +
        `<p style="font-size:0.85rem; color:var(--ink-secondary); margin:0;">No specific cloths pinned yet. Our Head Cutter will present curated books at your consultation.</p>`;
      return;
    }

    const itemsHtml = state.swatches
      .map(
        (s) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding-block:0.45rem; border-bottom:1px solid var(--rule-light); font-size:0.84rem;">
          <span><strong>${s.name}</strong> · <span class="t-mono">${s.weight}</span> (${s.mill})</span>
          <button type="button" data-remove-swatch="${s.id}" style="color:var(--oxblood); font-size:0.78rem; min-height:44px; padding-inline:6px;">Remove</button>
        </div>`
      )
      .join("");

    box.innerHTML = briefHtml + itemsHtml;
    box.querySelectorAll("[data-remove-swatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.CalderStore.removeSwatch(btn.getAttribute("data-remove-swatch"));
      });
    });
  }

  let lenisInstance = null;
  let lastTrigger = null;

  function openBookingDrawer(triggerEl) {
    lastTrigger = triggerEl || document.activeElement;
    const presetFormat = triggerEl?.getAttribute?.("data-booking-format");
    if (presetFormat) {
      const sel = document.getElementById("bookFormat");
      if (sel) sel.value = presetFormat;
    }
    document.getElementById("drawerBackdrop")?.classList.add("is-open");
    const drawer = document.getElementById("bookingDrawer");
    if (drawer) {
      drawer.classList.add("is-open");
      if (lenisInstance) lenisInstance.stop();
      renderDrawerContext(loadState());
      const firstInput = drawer.querySelector("select, input, button");
      setTimeout(() => firstInput?.focus(), 60);
    }
  }

  function closeBookingDrawer() {
    document.getElementById("drawerBackdrop")?.classList.remove("is-open");
    document.getElementById("bookingDrawer")?.classList.remove("is-open");
    if (lenisInstance) lenisInstance.start();
    if (lastTrigger && typeof lastTrigger.focus === "function") {
      lastTrigger.focus();
    }
  }

  window.openCalderBooking = openBookingDrawer;

  function setFieldError(inputId, msg) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(`${inputId}Error`);
    if (input) input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg || "";
    return !msg;
  }

  function buildIcs(booking) {
    const dt = booking.date.replace(/-/g, "");
    const hm = booking.timeSlot.replace(":", "") + "00";
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Calder & Vale//Savile Row//EN",
      "BEGIN:VEVENT",
      `UID:${booking.refCode}@calderandvale.co.uk`,
      `DTSTAMP:${dt}T090000Z`,
      `DTSTART:${dt}T${hm}`,
      "DURATION:PT60M",
      `SUMMARY:Calder & Vale — ${booking.format}`,
      `LOCATION:${booking.format}`,
      `DESCRIPTION:Reference ${booking.refCode}. 60-minute private bespoke consultation.`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    return URL.createObjectURL(blob);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const state = loadState();
    syncSavedUI(state);

    // Booking Drawer triggers
    document.querySelectorAll("[data-open-booking]").forEach((btn) => {
      btn.addEventListener("click", () => openBookingDrawer(btn));
    });
    document.getElementById("drawerBackdrop")?.addEventListener("click", closeBookingDrawer);
    document.querySelectorAll("[data-close-booking]").forEach((btn) => {
      btn.addEventListener("click", closeBookingDrawer);
    });

    // Escape closes drawers
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeBookingDrawer();
        const mob = document.getElementById("mobileDrawer");
        if (mob?.classList.contains("is-open")) {
          mob.classList.remove("is-open");
          document.querySelector("[data-mobile-menu]")?.setAttribute("aria-expanded", "false");
        }
      }
    });

    // Mobile Menu
    const mobBtn = document.querySelector("[data-mobile-menu]");
    const mobDrawer = document.getElementById("mobileDrawer");
    if (mobBtn && mobDrawer) {
      mobBtn.addEventListener("click", () => {
        const open = mobDrawer.classList.toggle("is-open");
        mobBtn.setAttribute("aria-expanded", open ? "true" : "false");
        mobBtn.textContent = open ? "Close" : "Menu";
      });
    }

    // Time slot buttons
    const slotInput = document.getElementById("bookSlot");
    document.querySelectorAll("[data-slot-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-slot-btn]").forEach((b) => b.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        if (slotInput) slotInput.value = btn.getAttribute("data-slot-btn");
      });
    });

    // Set default min date to today
    const dateInput = document.getElementById("bookDate");
    if (dateInput) {
      const today = new Date();
      const isoToday = today.toISOString().split("T")[0];
      dateInput.min = isoToday;
      if (!dateInput.value) {
        const nextWeek = new Date(today.getTime() + 5 * 86400000);
        if (nextWeek.getDay() === 0) nextWeek.setDate(nextWeek.getDate() + 1);
        dateInput.value = nextWeek.toISOString().split("T")[0];
      }
    }

    // Booking Form Validation & Submission
    const form = document.getElementById("bookingForm");
    const confirmBox = document.getElementById("bookingConfirmBox");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = document.getElementById("bookName")?.value.trim() || "";
        const email = document.getElementById("bookEmail")?.value.trim() || "";
        const phone = document.getElementById("bookPhone")?.value.trim() || "";
        const format = document.getElementById("bookFormat")?.value || "";
        const dateVal = document.getElementById("bookDate")?.value || "";
        const slotVal = document.getElementById("bookSlot")?.value || "11:00";

        let valid = true;
        if (name.length < 2) {
          valid = setFieldError("bookName", "Please enter your full name.") && valid;
        } else {
          setFieldError("bookName", "");
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
          valid = setFieldError("bookEmail", "Please enter a valid email address for your confirmation.") && valid;
        } else {
          setFieldError("bookEmail", "");
        }

        if (phone.replace(/\D/g, "").length < 7) {
          valid = setFieldError("bookPhone", "Please enter a contact telephone number.") && valid;
        } else {
          setFieldError("bookPhone", "");
        }

        const isoToday = new Date().toISOString().split("T")[0];
        if (!dateVal || dateVal < isoToday) {
          valid = setFieldError("bookDate", "Please select today or a future date.") && valid;
        } else {
          setFieldError("bookDate", "");
        }

        if (!valid) {
          form.querySelector('[aria-invalid="true"]')?.focus();
          return;
        }

        const rand = Math.floor(1000 + Math.random() * 9000);
        const refCode = `CV-${dateVal.replace(/-/g, "")}-${rand}`;
        const booking = {
          refCode,
          name,
          email,
          phone,
          format,
          date: dateVal,
          timeSlot: slotVal,
          swatches: loadState().swatches.map((s) => s.name)
        };
        window.CalderStore.saveBooking(booking);

        if (confirmBox) {
          const icsUrl = buildIcs(booking);
          form.style.display = "none";
          confirmBox.style.display = "block";
          confirmBox.innerHTML = `
            <span class="t-eyebrow" style="color:var(--success);">APPOINTMENT REQUEST RECEIVED</span>
            <h3 class="t-h3" style="margin-top:0.4rem; margin-bottom:0.75rem;">Reference ${refCode}</h3>
            <p style="font-size:0.92rem; color:var(--ink-secondary); margin-bottom:1rem;">
              Thank you, <strong>${name}</strong>. Our Head Cutter’s desk at 14 Clifford Street will confirm your <strong>${format}</strong> appointment for <strong>${dateVal} at ${slotVal}</strong> within 1 business day via <strong>${email}</strong>.
            </p>
            <div style="border-top:1px solid var(--rule-light); border-bottom:1px solid var(--rule-light); padding-block:0.85rem; margin-bottom:1.25rem; font-size:0.85rem;">
              <strong>What to expect:</strong> No obligation to commission on your first visit. Simply wear a comfortable shirt; we take 30+ measurements and review cloth books over espresso.
            </div>
            <div style="display:flex; gap:1rem; flex-wrap:wrap; align-items:center;">
              <a href="${icsUrl}" download="${refCode}.ics" class="btn-oxblood">Add to Calendar (.ics)</a>
              <button type="button" id="resetBookingBtn" class="btn-text-link">Modify or Book Another</button>
            </div>
          `;
          document.getElementById("resetBookingBtn")?.addEventListener("click", () => {
            confirmBox.style.display = "none";
            form.style.display = "flex";
          });
        }
      });
    }

    // FAQ Accordions
    document.querySelectorAll(".faq-q").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".faq-item");
        const open = item.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        const icon = btn.querySelector("[data-faq-icon]");
        if (icon) icon.textContent = open ? "−" : "+";
      });
    });

    // Global Swatch Toggle buttons
    document.querySelectorAll("[data-swatch-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.CalderStore.toggleSwatch({
          id: btn.getAttribute("data-swatch-id"),
          name: btn.getAttribute("data-swatch-name"),
          mill: btn.getAttribute("data-swatch-mill"),
          weight: btn.getAttribute("data-swatch-weight")
        });
      });
    });

    // Motion: Lenis + GSAP (Respecting prefers-reduced-motion)
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!prefersReduced && typeof window.Lenis === "function") {
      lenisInstance = new window.Lenis({
        lerp: 0.08,
        smoothWheel: true,
        wheelMultiplier: 0.9,
        syncTouch: false
      });
      if (window.gsap) {
        window.gsap.ticker.add((time) => lenisInstance.raf(time * 1000));
        window.gsap.ticker.lagSmoothing(0);
        if (window.ScrollTrigger) {
          window.gsap.registerPlugin(window.ScrollTrigger);
          lenisInstance.on("scroll", window.ScrollTrigger.update);
        }
      }
    }
  });
})();
