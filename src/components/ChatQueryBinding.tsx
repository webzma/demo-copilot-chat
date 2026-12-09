"use client";

import React, { createContext, useContext } from "react";
import {
  CopilotChatInput,
  type CopilotChatInputProps,
} from "@copilotkit/react-core/v2";

type BindQuery = (message: string) => void;

const ChatQueryBindingContext = createContext<BindQuery>(() => {});

/**
 * CopilotChat v2 overrides its public `onSubmitMessage` prop with the internal
 * submit handler, so the callback never fires. The input slot does receive the
 * internal handler, which lets us run our binding *before* the run starts.
 */
export function ChatQueryBindingProvider({
  onBeforeSubmit,
  children,
}: {
  onBeforeSubmit: BindQuery;
  children: React.ReactNode;
}) {
  return (
    <ChatQueryBindingContext.Provider value={onBeforeSubmit}>
      {children}
    </ChatQueryBindingContext.Provider>
  );
}

export function BoundCopilotChatInput(props: CopilotChatInputProps) {
  const bindQuery = useContext(ChatQueryBindingContext);
  const { onSubmitMessage, ...rest } = props;

  return (
    <CopilotChatInput
      {...rest}
      onSubmitMessage={(value: string) => {
        bindQuery(value);
        onSubmitMessage?.(value);
      }}
    />
  );
}
