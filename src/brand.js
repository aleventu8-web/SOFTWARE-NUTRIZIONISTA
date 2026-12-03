// Logo di Software Coach (freccia verde che sale, con ombra): disegno vettoriale ricavato dalle immagini
// in docs/logo/. Usato dal menu e dal primo avvio dello Studio e come icona delle pagine (favicon).
// È il marchio del programma, non di chi lo usa: l'intestazione dei PDF resta quella del Profilo.

export const LOGO_VIEWBOX = '110 122 762 762';
export const LOGO_GREEN = '#205a37';
export const LOGO_SHADOW = '#cccccc'; // su sfondo chiaro
export const LOGO_SHADOW_DARK = '#cbd6db'; // su sfondo scuro
export const LOGO_OFFSET = 21; // spostamento dell'ombra (in basso a destra)
export const LOGO_PATH =
  'M145 773.4C135.3 768.9 130 760.9 130 750.7C130 742.3 132.7 738.9 166.5 704.8C184.2 687 211.6 659.2 227.5 643C290 579.3 326.3 547.7 349.5 536.8C356 533.8 357.2 533.5 367.1 533.5C377.7 533.5 377.8 533.5 386.1 537.8C402.9 546.3 412.8 555.9 440.6 590.5C458.4 612.7 459.1 613.4 462.3 612.6C464.4 612.1 500.7 574.9 518.6 555C521.3 552 526.2 546.6 529.5 543C542.4 529 583.7 479.7 603 455.3C604.4 453.6 612 444.1 620 434.2C636.2 414.1 643.7 404.5 655.5 389C660 383.2 669.9 370.6 677.6 361C685.3 351.4 694.3 339.9 697.6 335.5C700.9 331.1 705.8 324.6 708.6 321.1C711.3 317.6 715.8 311.7 718.5 308C721.2 304.3 728.1 295.4 733.8 288.2C744 275.2 745.7 272 742.1 272C739.9 272 722.3 276.1 682 286.2C649.7 294.2 645 294.5 636.3 289.4C624.6 282.6 621.5 264.2 630.2 253.6C635.1 247.6 641.7 244.9 663 240.1C668.2 238.9 675.2 237.2 678.5 236.4C685.6 234.5 688.4 233.9 701 231.1C721.2 226.6 729.6 224.8 733 224C743.8 221.5 763.7 217.3 770.8 216C781.3 214 787.6 212.8 792 211.9C810.9 208.1 822.2 211.5 828.4 222.9C833.4 232.2 833.4 232.3 820 311.5C813.3 351.1 807.3 387.1 806.6 391.5C804.9 401.7 803.7 404.6 799.2 409.3C786.2 422.7 762.6 417.2 757.5 399.6C756.6 396.3 756 392.2 756.3 390.6C756.6 388.9 758.9 375.2 761.4 360.1C767.1 326.4 766.9 325.6 755.8 340.3C752.4 344.8 741.1 359.5 730.6 373C720.2 386.5 707.1 403.4 701.6 410.5C621 514.7 552 595 493.6 652.3C471.7 673.9 462.4 677.2 447 668.9C437.9 664.1 416.8 641.3 399 617.2C385.5 598.8 370.8 584 366.1 584C358.2 584 312.7 626 239.2 701.4C211.9 729.4 185.6 756.3 180.9 761.1C166.9 775.5 156.8 778.9 145 773.4Z';

// SVG completo; con dark=true l'ombra è chiara (per fondi scuri)
export const logoSvg = (dark = false) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEWBOX}"><path fill="${dark ? LOGO_SHADOW_DARK : LOGO_SHADOW}" transform="translate(${LOGO_OFFSET} ${LOGO_OFFSET})" d="${LOGO_PATH}"/><path fill="${LOGO_GREEN}" d="${LOGO_PATH}"/></svg>`;

// Icona della scheda del browser: ombra chiara se il sistema è in tema scuro
export const faviconSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEWBOX}"><style>.s{fill:${LOGO_SHADOW}}@media (prefers-color-scheme:dark){.s{fill:${LOGO_SHADOW_DARK}}}</style><path class="s" transform="translate(${LOGO_OFFSET} ${LOGO_OFFSET})" d="${LOGO_PATH}"/><path fill="${LOGO_GREEN}" d="${LOGO_PATH}"/></svg>`;

// <link rel="icon"> da mettere nell'<head> delle pagine compilate
export const faviconLink = () =>
  `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(faviconSvg())}">`;
