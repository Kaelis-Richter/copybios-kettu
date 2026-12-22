import React from "react";

export interface SelectableBioProps {
  text: unknown;
  bio?: unknown;
  textVariant?: unknown;
  userId?: unknown;
}

export interface SelectableBioDeps {
  TextInput: React.ComponentType<any>;
  getStyle?: (textVariant?: string) => any;
  isEnabled?: () => boolean;
}

/**
 * Crea el componente que envuelve el resultado original de BioText.
 * Antes de la pulsación larga devuelve el elemento de Discord clonado con `onLongPress`;
 * durante la selección lo sustituye por un TextInput de solo lectura con todo el texto.
 */
export function createSelectableBio({ TextInput, getStyle, isEnabled }: SelectableBioDeps) {
  return function SelectableBio({ text, bio, textVariant, userId }: SelectableBioProps) {
    const bioText = typeof bio === "string" ? bio : "";
    const variant = typeof textVariant === "string" ? textVariant : undefined;
    const userKey = typeof userId === "string" || typeof userId === "number" ? String(userId) : "";
    // Incluir usuario y bio en la clave evita que una selección antigua siga activa si cambian las props.
    const selectionKey = `${userKey}\u0000${bioText}`;
    const [selectedKey, setSelectedKey] = React.useState<string | null>(null);

    if (!React.isValidElement(text)) return text as any;

    const selecting = selectedKey === selectionKey && bioText.trim().length > 0;
    if (!selecting) {
      const originalOnLongPress = (text.props as any)?.onLongPress;
      return React.cloneElement(text as React.ReactElement<any>, {
        onLongPress: (event: any) => {
          if (typeof originalOnLongPress === "function") originalOnLongPress(event);
          // Comprobar el ajuste también aquí hace que desactivar afecte incluso a bios ya montadas.
          if (isEnabled && !isEnabled()) return;
          setSelectedKey(selectionKey);
        },
      });
    }

    return React.createElement(TextInput, {
      value: bioText,
      multiline: true,
      scrollEnabled: false,
      autoFocus: true,
      selectTextOnFocus: true,
      showSoftInputOnFocus: false,
      caretHidden: true,
      onChangeText: () => undefined,
      onBlur: () => setSelectedKey(null),
      style: getStyle?.(variant),
    });
  };
}
