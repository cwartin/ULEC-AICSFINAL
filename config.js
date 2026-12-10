/* Site configuration — edit this file. */
window.SITE_CONFIG = {
  /*
   * Google Sheet web-app URL (see google-apps-script/Code.gs for setup).
   * Looks like: "https://script.google.com/macros/s/AKfy.../exec"
   *
   * When set: submissions go into your Sheet as "pending", and every row you
   * mark "approved" shows on the site automatically.
   *
   * Leave empty ("") for testing: submissions stay in this browser only and
   * can be reviewed at admin.html.
   */
  sheetEndpoint: "https://script.google.com/macros/s/AKfycbyy-h91h7ffFQL1pnnNYXfoc9NwiEyd90C1i3KUEvnVYtI6ptHXYtbwJSCVOcV8z9nojA/exec",

  /* Themes used to organize published responses. */
  themes: [
    { id: "authorship", label: "Authorship" },
    { id: "skill",      label: "Skill & craft" },
    { id: "labor",      label: "Labor & value" },
    { id: "process",    label: "Process & tools" },
    { id: "ethics",     label: "Ethics" },
    { id: "future",     label: "The future" },
  ],

  /* Questions contributors can respond to. */
  prompts: [
    "Have you ever used AI on a design project and felt unsure whether the final result still felt like “yours”?",
    "What part of your design process would you never hand over to AI?",
    "Has AI changed what you think a designer’s skill actually is?",
    "How has AI affected the way design work is valued or paid for?",
    "What do you think designers should be learning right now?",
  ],
};
