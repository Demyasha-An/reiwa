import base from "./gift-event.css?inline";
import styles from "./styles.css?inline";
import clicker from "./clicker.css?inline";
import game from "./gift-game.css?inline";

/**
 * The game's complete stylesheet. `?inline` keeps it as a string so it can be
 * placed inside the screen's shadow root and never touches Reiwa's CSS.
 */
export const giftEventCss = [base, styles, clicker, game].join("\n");
