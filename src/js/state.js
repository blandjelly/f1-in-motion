/* Mutable flags shared between modules. An imported `let` cannot be reassigned by the importer,
   so values that several modules write live on this object instead. */
export const ui = {
  lapsDirty: true   // the lap table on the Finish panel needs redrawing (set by physics and start lights, cleared by the HUD)
};
