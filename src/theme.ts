import { findByProps } from "@vendetta/metro";

function safeFindByProps(...props: string[]): any {
  try {
    return findByProps(...props);
  } catch {
    return undefined;
  }
}

// Unbound v1.0.3 usa body-md/normal; Discord 349.9 usa text-md/normal como variante por defecto de BioText.
const TEXT_VARIANT_FALLBACKS = ["text-md/normal", "body-md/normal"];

let typographyModule: any;
let tokenModule: any;

export function getBioInputStyle(textVariant?: string): any[] {
  // Los módulos pueden no estar inicializados cuando se carga el plugin; se resuelven al primer render.
  typographyModule ??= safeFindByProps("TextStyleSheet");
  tokenModule ??= safeFindByProps("colors", "unsafe_rawColors");

  const sheet = typographyModule?.TextStyleSheet;
  const colors = tokenModule?.colors ?? tokenModule?.unsafe_rawColors;

  let variantStyle: any;
  if (sheet) {
    const candidates = textVariant ? [textVariant, ...TEXT_VARIANT_FALLBACKS] : TEXT_VARIANT_FALLBACKS;
    for (const variant of candidates) {
      if (sheet[variant]) {
        variantStyle = sheet[variant];
        break;
      }
    }
  }

  return [
    variantStyle,
    {
      color: colors?.TEXT_DEFAULT ?? colors?.textDefault,
      margin: 0,
      padding: 0,
      paddingTop: 0,
      paddingBottom: 0,
      textAlignVertical: "top",
    },
  ];
}
