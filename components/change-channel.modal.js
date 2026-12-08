"use client";
import React, { useState } from "react";
import BaseModal, { ModalActions, ModalButton, ModalSelect } from "./base-modal.component";

export default function ChangeChannelModal({
  onClose,
  onSubmit,
  channels,
}) {
  const [selectedChannelId, setSelectedChannelId] = useState("");

  const channelOptions = channels.map((channel) => ({
    value: channel.id.toString(),
    label: channel.name,
  }));

  const handleSave = () => {
    if (!selectedChannelId) return;
    onSubmit(parseInt(selectedChannelId));
  };

  return (
    <BaseModal
      isOpen={true}
      onClose={onClose}
      title="Cambiar canal"
      subtitle="Selecciona el nuevo canal para los contratos seleccionados"
      maxWidth="max-w-md"
    >
      <ModalSelect
        label="Seleccionar nuevo canal"
        id="channelSelect"
        value={selectedChannelId}
        onChange={(e) => setSelectedChannelId(e.target.value)}
        options={channelOptions}
        placeholder="Selecciona un canal"
        required
      />

      <ModalActions>
        <ModalButton
          variant="ghost"
          onClick={onClose}
        >
          Cancelar
        </ModalButton>
        <ModalButton
          variant="primary"
          onClick={handleSave}
          disabled={!selectedChannelId}
          icon="save"
        >
          Guardar
        </ModalButton>
      </ModalActions>
    </BaseModal>
  );
}
