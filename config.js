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

  /* 1–5 rating questions, answered with ✶ in the submission form. */
  ratings: [
    { id: "workflow", short: "AI changed my workflow",
      question: "On a scale of 1–5, how much has AI changed your design workflow?",
      low: "Not at all", high: "Completely" },
    { id: "comfort", short: "Comfort using AI",
      question: "On a scale of 1–5, how comfortable are you using AI in your creative process?",
      low: "Not comfortable", high: "Very comfortable" },
    { id: "concern", short: "Concern for skill value",
      question: "On a scale of 1–5, how concerned are you about AI reducing the value of design skills?",
      low: "Not concerned", high: "Very concerned" },
    { id: "judgment", short: "Importance of human judgment",
      question: "On a scale of 1–5, how important is human judgment in your current design process?",
      low: "Not important", high: "Essential" },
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
