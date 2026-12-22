import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import TestRenderer, { act, type ReactTestRenderer } from "react-test-renderer";

import { createSelectableBio } from "../src/selectable-bio";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const TextInput = "TextInput" as any;
const TEXT_HOST = "Text" as any;
const TEXT_INPUT_HOST = "TextInput" as any;

function setup() {
  const styles: Array<string | undefined> = [];
  const SelectableBio = createSelectableBio({
    TextInput,
    getStyle: (variant) => {
      styles.push(variant);
      return [{ variant }, { field: true }];
    },
  });

  function Host(props: any) {
    return <SelectableBio {...props} />;
  }

  return { Host, styles };
}

function render(element: React.ReactElement): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

function longPressText(renderer: ReactTestRenderer) {
  act(() => {
    renderer.root.findByType(TEXT_HOST).props.onLongPress({ nativeEvent: {} });
  });
}

test("antes de pulsar muestra el texto original y la pulsación larga abre el TextInput", () => {
  const { Host, styles } = setup();
  const original = React.createElement("Text", { testID: "bio", selectable: false }, "Hola mundo");
  const renderer = render(
    React.createElement(Host, { text: original, bio: "Hola mundo", textVariant: "text-md/normal", userId: "u1" }),
  );

  const text = renderer.root.findByType(TEXT_HOST);
  assert.equal(text.props.children, "Hola mundo");
  assert.equal(text.props.selectable, false, "no debe mutar ni forzar selectable en el elemento original");
  assert.equal(typeof text.props.onLongPress, "function");
  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  assert.equal((original.props as any).onLongPress, undefined, "clonar no debe mutar el elemento original");

  longPressText(renderer);

  const input = renderer.root.findByType(TEXT_INPUT_HOST);
  assert.equal(input.props.value, "Hola mundo");
  assert.equal(input.props.multiline, true);
  assert.equal(input.props.scrollEnabled, false);
  assert.equal(input.props.autoFocus, true);
  assert.equal(input.props.selectTextOnFocus, true);
  assert.equal(input.props.showSoftInputOnFocus, false);
  assert.equal(input.props.caretHidden, true);
  assert.deepEqual(input.props.style, [{ variant: "text-md/normal" }, { field: true }]);
  assert.deepEqual(styles, ["text-md/normal"]);
  assert.equal(input.props.onChangeText("texto cambiado"), undefined);
  assert.equal(renderer.root.findByType(TEXT_INPUT_HOST).props.value, "Hola mundo");
});

test("al perder el foco vuelve al texto original", () => {
  const { Host } = setup();
  const original = React.createElement("Text", { testID: "bio" }, "Biografía");
  const renderer = render(React.createElement(Host, { text: original, bio: "Biografía", userId: "u1" }));

  longPressText(renderer);
  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 1);

  act(() => {
    renderer.root.findByType(TEXT_INPUT_HOST).props.onBlur();
  });

  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  const text = renderer.root.findByType(TEXT_HOST);
  assert.equal(text.props.children, "Biografía");
  assert.equal(text.props.testID, "bio");
});

test("un perfil sin bio o con espacios no entra en modo selección", () => {
  for (const bio of ["", "   ", "\n\t "]) {
    const { Host, styles } = setup();
    const renderer = render(
      React.createElement(Host, { text: React.createElement("Text", null, "Sin bio"), bio, userId: "u1" }),
    );

    longPressText(renderer);

    assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
    assert.equal(renderer.root.findByType(TEXT_HOST).props.children, "Sin bio");
    assert.deepEqual(styles, []);
    act(() => renderer.unmount());
  }
});

test("funciona en perfiles propios y ajenos con una biografía larga", () => {
  const longBio = `${"Línea con emoji 🙂 y acentos áéíóú\n".repeat(120)}Fin de la biografía`;

  for (const userId of ["propio-123", "ajeno-456", 789]) {
    const { Host } = setup();
    const renderer = render(
      React.createElement(Host, {
        text: React.createElement("Text", null, longBio),
        bio: longBio,
        textVariant: "text-lg/medium",
        userId,
      }),
    );

    longPressText(renderer);

    const input = renderer.root.findByType(TEXT_INPUT_HOST);
    assert.equal(input.props.value, longBio);
    assert.equal(input.props.value.length, longBio.length);
    assert.deepEqual(input.props.style, [{ variant: "text-lg/medium" }, { field: true }]);
    act(() => renderer.unmount());
  }
});

test("varios renders mantienen la selección y un cambio de bio o usuario la reinicia", () => {
  const { Host } = setup();
  const bio = "Biografía estable";
  const renderWith = (renderer: ReactTestRenderer, nextBio: string, nextUserId: string) => {
    act(() => {
      renderer.update(
        React.createElement(Host, {
          text: React.createElement("Text", null, nextBio),
          bio: nextBio,
          textVariant: "text-md/normal",
          userId: nextUserId,
        }),
      );
    });
  };

  const renderer = render(
    React.createElement(Host, {
      text: React.createElement("Text", null, bio),
      bio,
      textVariant: "text-md/normal",
      userId: "u1",
    }),
  );

  longPressText(renderer);
  for (let i = 0; i < 5; i++) renderWith(renderer, bio, "u1");
  assert.equal(renderer.root.findByType(TEXT_INPUT_HOST).props.value, bio);

  renderWith(renderer, "Otra biografía", "u1");
  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  assert.equal(renderer.root.findByType(TEXT_HOST).props.children, "Otra biografía");

  longPressText(renderer);
  assert.equal(renderer.root.findByType(TEXT_INPUT_HOST).props.value, "Otra biografía");

  renderWith(renderer, "Otra biografía", "u2");
  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  act(() => renderer.unmount());
});

test("props inesperadas o un resultado inválido no rompen el componente", () => {
  const { Host, styles } = setup();

  const invalid = render(React.createElement(Host, { text: null, bio: "Hola", userId: "u1" }));
  assert.equal(invalid.toJSON(), null);
  act(() => invalid.unmount());

  const invalidBio = render(
    React.createElement(Host, { text: React.createElement("Text", null, "Texto"), bio: 123, userId: { id: 1 } }),
  );
  longPressText(invalidBio as ReactTestRenderer);
  assert.equal(invalidBio.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  act(() => invalidBio.unmount());

  const weirdVariant = render(
    React.createElement(Host, {
      text: React.createElement("Text", null, "Texto"),
      bio: "Texto",
      textVariant: { raro: true },
      userId: { id: 1 },
    }),
  );
  longPressText(weirdVariant);
  assert.equal(weirdVariant.root.findByType(TEXT_INPUT_HOST).props.value, "Texto");
  assert.deepEqual(
    weirdVariant.root.findByType(TEXT_INPUT_HOST).props.style,
    [{ variant: undefined }, { field: true }],
  );
  assert.deepEqual(styles, [undefined]);
  act(() => weirdVariant.unmount());
});

test("el ajuste desactivado bloquea la pulsación larga incluso en una bio ya montada", () => {
  let enabled = true;
  const SelectableBio = createSelectableBio({
    TextInput,
    isEnabled: () => enabled,
  });
  const renderer = render(
    React.createElement(SelectableBio, {
      text: React.createElement("Text", null, "Bio montada"),
      bio: "Bio montada",
      userId: "u1",
    }),
  );

  enabled = false;
  longPressText(renderer);
  assert.equal(renderer.root.findAllByType(TEXT_INPUT_HOST).length, 0);
  assert.equal(renderer.root.findByType(TEXT_HOST).props.children, "Bio montada");

  enabled = true;
  longPressText(renderer);
  assert.equal(renderer.root.findByType(TEXT_INPUT_HOST).props.value, "Bio montada");
});

test("conserva el onLongPress original y los hijos interactivos del texto", () => {
  const { Host } = setup();
  let originalCalls = 0;
  const linkPress = () => undefined;
  const original = React.createElement(
    "Text",
    {
      onLongPress: () => {
        originalCalls++;
      },
    },
    React.createElement("Text", { onPress: linkPress }, "enlace"),
    " y texto",
  );

  const renderer = render(React.createElement(Host, { text: original, bio: "enlace y texto", userId: "u1" }));

  const link = renderer.root.findAllByType(TEXT_HOST)[1];
  assert.equal(link.props.onPress, linkPress, "los enlaces conservan su onPress original");

  longPressText(renderer);

  assert.equal(originalCalls, 1);
  assert.equal(renderer.root.findByType(TEXT_INPUT_HOST).props.value, "enlace y texto");
  act(() => renderer.unmount());
});
