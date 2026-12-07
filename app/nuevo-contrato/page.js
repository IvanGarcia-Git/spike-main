"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import CreateCustomerForm from "@/components/create-customer.form";
import CreateContractForm from "@/components/create-contract.form";
import { useRouter } from "next/navigation";
import { getCookie } from "cookies-next";
import { authGetFetch, authFetch } from "@/helpers/server-fetch.helper";
import { isCustomerDataValid } from "@/helpers/validation.helper";
import { validateIBANMath, getCupsError } from "@/helpers/validation.helper";
import {
  findOversizedFiles,
  oversizedFilesMessage,
  readUploadError,
  failedBatchUploadsMessage,
} from "@/helpers/upload.helper";
import ConfirmContractModal from "@/components/confirm-create-contract.modal";
import useAutoSaveDraft from "@/hooks/useAutoSaveDraft";
import { AutoSaveIndicator, RestoreDraftModal } from "@/components/auto-save-indicator";
import { toast } from "react-toastify";

export default function CreateContractPage() {
  const router = useRouter();
  const [documentType, setDocumentType] = useState("NIF / DNI");
  const [companies, setCompanies] = useState([]);
  const [customerData, setCustomerData] = useState({
    name: "",
    surnames: "",
    nationalId: "",
    nationality: "",
    email: "",
    address: "",
    zipCode: "",
    province: "",
    populace: "",
    phoneNumber: "",
    iban: "",
    holderChange: false,
    newCreation: false,
    type: "B2C",
  });
  const [newContractComment, setNewContractComment] = useState({
    initialComment: "",
  });
  const [selectedFile, setSelectedFile] = useState(null);

  const cpRegex = /^(0[1-9]|[1-4][0-9]|5[0-2])\d{3}$/;
  // Validación de teléfono español: 9 dígitos empezando por 6, 7, 8 o 9 (con o sin prefijo +34)
  const phoneNumberRegex = /^(\+34)?[6789]\d{8}$/;
  const dniRegex = /^[0-9]{8}[A-Z]$/;
  const nieRegex = /^[X|Y|Z]\d{7}[A-Z]$/;

  const getCustomerDetails = async (customerUuid) => {
    const jwtToken = getCookie("factura-token");

    try {
      const response = await authGetFetch(`customers/simple/${customerUuid}`, jwtToken);
      if (response.ok) {
        const customer = await response.json();

        updateCustomerData(customer);
      } else {
        toast.error("Error al cargar los detalles del cliente.");
      }
    } catch (error) {
      console.error("Error obteniendo los detalles del cliente:", error);
    }
  };

  useEffect(() => {
    const queryParams = new URLSearchParams(window.location.search);
    const customerUuid = queryParams.get("customerUuid");
    const leadSheetUuid = queryParams.get("leadSheetUuid");

    if (customerUuid) {
      setIsLoadingFromLeadSheet(true);
      getCustomerDetails(customerUuid);
    } else if (leadSheetUuid) {
      setIsLoadingFromLeadSheet(true);
      getLeadSheet(leadSheetUuid);
    }
  }, [router]);

  const getLeadSheet = async (leadSheetUuid) => {
    const jwtToken = getCookie("factura-token");

    try {
      const response = await authGetFetch(`lead-sheets/${leadSheetUuid}`, jwtToken);
      if (response.ok) {
        const customer = await response.json();

        updateCustomerData(customer);
      } else {
        toast.error("Error al cargar los detalles del cliente.");
      }
    } catch (error) {
      console.error("Error obteniendo los detalles del cliente:", error);
    }
  };

  const [contractLuzData, setContractLuzData] = useState({
    type: "Luz",
    companyId: "",
    rateId: "",
    cups: "",
    maintenance: false,
    electronicBill: false,
    extraInfo: "",
    virtualBat: false,
    solarPlates: false,
    contractedPowers: Array(6).fill(""),
    selectedFiles: [],
  });

  const [contractGasData, setContractGasData] = useState({
    type: "Gas",
    companyId: "",
    rateId: "",
    cups: "",
    maintenance: false,
    electronicBill: false,
    extraInfo: "",
    product: "", // RL1, RL2...RL6
    selectedFiles: [],
  });

  const getCompanies = async () => {
    const jwtToken = getCookie("factura-token");
    try {
      const response = await authGetFetch("companies/", jwtToken);
      if (response.ok) {
        const companiesResponse = await response.json();
        setCompanies(companiesResponse);
      } else {
        toast.error("Error cargando la información de las compañías");
      }
    } catch (error) {
      console.error("Error enviando la solicitud:", error);
    }
  };

  useEffect(() => {
    getCompanies();
  }, []);

  const updateCustomerData = (customer) => {
    setCustomerData((prev) => ({
      ...prev,
      name: customer.name || "",
      surnames: customer.surnames || "",
      nationalId: customer.nationalId || "",
      nationality: customer.nationality || "",
      email: customer.email || "",
      address: customer.address || "",
      zipCode: customer.zipCode || "",
      cif: customer.cif || "",
      tradeName: customer.tradeName || "",
      province: customer.province || "",
      populace: customer.populace || "",
      phoneNumber: customer.phoneNumber || "",
      iban: customer.iban || "",
      holderChange: customer.holderChange || false,
      newCreation: customer.newCreation || false,
      type: customer.type || "B2C",
    }));
  };

  const isContractLuzValid = () => {
    if (!contractLuzData?.isSelected) return true;

    return (
      contractLuzData?.companyId &&
      contractLuzData?.rateId &&
      contractLuzData?.cups &&
      contractLuzData?.contractedPowers.length > 0
    );
  };

  const isContractGasValid = () => {
    if (!contractGasData?.isSelected) return true;

    return (
      contractGasData?.companyId &&
      contractGasData?.rateId &&
      contractGasData?.cups &&
      contractGasData?.product
    );
  };

  const handleCustomerUpdate = (updatedCustomerData) => {
    setCustomerData(updatedCustomerData);
  };

  const handleContractLuzUpdate = (updatedContractData) => {
    setContractLuzData(updatedContractData);
  };

  const handleContractGasUpdate = (updatedContractData) => {
    setContractGasData(updatedContractData);
  };

  const handleSelectChange = (e) => {
    const selectedType = e.target.value;
    setDocumentType(selectedType);

    setCustomerData((prev) => ({
      ...prev,
      nationalId: "",
      nationality: selectedType === "NIF / DNI" ? "España" : "",
    }));
  };

  const [duplicatedCustomers, setDuplicatedCustomers] = useState([]);
  const [openDuplicityModal, setOpenDuplicityModal] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [isLoadingFromLeadSheet, setIsLoadingFromLeadSheet] = useState(false);

  // Key que se incrementa al restaurar un borrador para forzar el remount
  // de los CreateContractForm hijos, que tienen estado interno propio
  // (formData, isSelected) y no se sincronizan con el padre tras la restauración.
  const [formInstanceKey, setFormInstanceKey] = useState(0);

  // Ref to prevent showing draft modal twice
  const draftModalShownRef = useRef(false);

  // Combinar todos los datos para el autoguardado
  const draftData = useMemo(
    () => ({
      customerData,
      contractLuzData,
      contractGasData,
      newContractComment,
      documentType,
    }),
    [customerData, contractLuzData, contractGasData, newContractComment, documentType]
  );

  // Hook de autoguardado
  const {
    hasDraft,
    draftData: savedDraftData,
    lastSaved,
    clearDraft,
    getLastSavedText,
  } = useAutoSaveDraft("contract_energy_new", draftData, {
    enabled: !isLoadingFromLeadSheet,
    debounceMs: 2000,
  });

  // Mostrar modal de restauración si hay borrador al montar
  useEffect(() => {
    // Prevent showing modal twice
    if (draftModalShownRef.current) return;

    // Solo mostrar si no viene de leadSheet/customer
    const queryParams = new URLSearchParams(window.location.search);
    const hasExternalData = queryParams.get("customerUuid") || queryParams.get("leadSheetUuid");

    if (!hasExternalData && hasDraft && savedDraftData) {
      // Check if saved draft has REAL user data (not just defaults like type: "B2C")
      const savedCustomer = savedDraftData.customerData;
      const hasRealUserData = savedCustomer && (
        savedCustomer.name?.trim() ||
        savedCustomer.surnames?.trim() ||
        savedCustomer.nationalId?.trim() ||
        savedCustomer.phoneNumber?.trim() ||
        savedCustomer.email?.trim() ||
        savedCustomer.address?.trim()
      );

      // Verificar si el formulario actual está vacío
      const isFormEmpty = !customerData.name && !customerData.surnames;

      // Only show modal if draft has real data AND current form is empty
      if (hasRealUserData && isFormEmpty) {
        draftModalShownRef.current = true;
        setShowRestoreModal(true);
      }
    }
  }, [hasDraft, savedDraftData]);

  // Restaurar borrador
  const handleRestoreDraft = () => {
    if (savedDraftData) {
      if (savedDraftData.customerData) {
        setCustomerData(savedDraftData.customerData);
      }
      if (savedDraftData.contractLuzData) {
        setContractLuzData(savedDraftData.contractLuzData);
      }
      if (savedDraftData.contractGasData) {
        setContractGasData(savedDraftData.contractGasData);
      }
      if (savedDraftData.newContractComment) {
        setNewContractComment(savedDraftData.newContractComment);
      }
      if (savedDraftData.documentType) {
        setDocumentType(savedDraftData.documentType);
      }
      // Fuerza el remount de los formularios hijos para que hidraten su
      // estado interno con los datos restaurados (initialData). Sin esto,
      // sus estados internos seguirían en defaults vacíos y sobreescribirían
      // los datos al primer click del usuario sobre la tarjeta.
      setFormInstanceKey((k) => k + 1);
    }
    setShowRestoreModal(false);
  };

  // Descartar borrador
  const handleDiscardDraft = () => {
    clearDraft();
    setShowRestoreModal(false);
  };

  // ¿Hay algún dato del cliente rellenado? En un borrador basta con uno para
  // guardar el cliente (parcial) y no perder lo que se ha escrito.
  const hasAnyCustomerData = () => {
    const fields = [
      "name", "surnames", "nationalId", "email", "phoneNumber", "address",
      "zipCode", "province", "populace", "iban", "cif", "tradeName",
    ];
    return fields.some((field) => String(customerData?.[field] ?? "").trim() !== "");
  };

  // Sube los documentos de un contrato ya creado. Devuelve un mensaje de error o null.
  const uploadContractFiles = async (contractUuid, selectedFiles, jwtToken) => {
    const files = (selectedFiles || [])
      .map((item) => (item?.file ? item.file : item))
      .filter((file) => file instanceof File);
    if (files.length === 0) return null;

    const formData = new FormData();
    formData.append("contractUuid", contractUuid);
    for (const file of files) {
      formData.append("contractDocuments", file);
    }

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/contract-documents/batch`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${jwtToken}` },
          body: formData,
        }
      );
      if (!response.ok) return await readUploadError(response);
      const data = await response.json().catch(() => null);
      return failedBatchUploadsMessage(data);
    } catch (error) {
      console.error("Error subiendo documentos:", error);
      return "No se pudieron subir los documentos. Inténtalo de nuevo desde la ficha.";
    }
  };

  const handleCreateContract = async (isDraft = true) => {
    // Validación básica: al menos un tipo de contrato debe estar seleccionado
    if (!contractLuzData.isSelected && !contractGasData.isSelected) {
      toast.error("Debes seleccionar al menos un tipo de contrato (Luz o Gas).");
      return;
    }

    // CUPS: si está rellenado debe tener exactamente 20 caracteres (también en borrador)
    for (const [label, data] of [["Luz", contractLuzData], ["Gas", contractGasData]]) {
      if (!data?.isSelected) continue;
      const cupsError = getCupsError(data.cups);
      if (cupsError) {
        toast.error(`Contrato de ${label}: ${cupsError}.`);
        return;
      }
    }

    // Documentos: avisar antes de enviar si alguno supera el tamaño máximo
    const oversized = [
      ...(contractLuzData?.isSelected ? findOversizedFiles(contractLuzData.selectedFiles) : []),
      ...(contractGasData?.isSelected ? findOversizedFiles(contractGasData.selectedFiles) : []),
    ];
    if (oversized.length > 0) {
      toast.error(oversizedFilesMessage(oversized));
      return;
    }

    //Validaciones
    if (!isDraft) {
      // Email siempre es opcional
      if (!isCustomerDataValid(customerData, false)) {
        toast.error("Por favor, rellena todos los campos del cliente.");
        return;
      }

      // Validar que se haya seleccionado un origen
      if (!customerData.originId) {
        toast.error("Por favor, selecciona el origen del cliente.");
        return;
      }

      if (!isContractLuzValid() || !isContractGasValid()) {
        toast.error("Por favor, rellena todos los campos de los contratos seleccionados.");
        return;
      }
      if (!validateIBANMath(customerData.iban)) {
        toast.error("El IBAN no es válido. Por favor, corrígelo.");
        return;
      } else if (!cpRegex.test(customerData.zipCode)) {
        toast.error(
          "Por favor, introduce un código postal válido de España (5 dígitos, entre 01000 y 52999)."
        );
        return;
      } else if (!phoneNumberRegex.test(customerData.phoneNumber)) {
        toast.error("Por favor, introduce un número de teléfono válido (9 dígitos, empezando por 6, 7, 8 o 9).");
        return;
      } else if (documentType === "NIE" && !nieRegex.test(customerData.nationalId)) {
        toast.error("Por favor, introduce un NIE válido.");
        return;
      } else if (documentType === "NIF / DNI" && !dniRegex.test(customerData.nationalId)) {
        toast.error("Por favor, introduce un DNI válido.");
        return;
      }
    }

    // Verificar si debemos crear un cliente o no
    // Para borradores: se crea con los datos que haya (aunque estén incompletos)
    // Para contratos finales: siempre se requiere cliente (ya validado arriba)
    const shouldCreateCustomer = isDraft ? hasAnyCustomerData() : true;

    const customerDataToSend = {
      ...customerData,
      cif: customerData.cif?.trim() === "" ? null : customerData.cif?.trim(),
      tradeName: customerData.tradeName?.trim() === "" ? null : customerData.tradeName?.trim(),
      nationality:
        customerData.nationality?.trim() === "" ? null : customerData.nationality?.trim(),
    };

    delete customerDataToSend.id;
    delete customerDataToSend.uuid;

    try {
      const jwtToken = getCookie("factura-token");

      if (!isDraft) {
        if (!isConfirmed) {
          const params = {
            phoneNumber: customerDataToSend.phoneNumber,
            email: customerDataToSend.email,
            iban: customerDataToSend.iban,
          };

          if (contractLuzData.isSelected && contractLuzData.cups) {
            params.cups = contractLuzData.cups;
          }

          else if (contractGasData.isSelected && contractGasData.cups) {
            params.cups = contractGasData.cups;
          }

          const queryParams = new URLSearchParams(params).toString();

          const duplicatedCustomersResponse = await authGetFetch(
            `customers/check/duplicity?${queryParams}`,
            jwtToken
          );

          if (duplicatedCustomersResponse.ok) {
            const duplicatedCustomersData = await duplicatedCustomersResponse.json();

            if (duplicatedCustomersData.length > 0) {
              setDuplicatedCustomers(duplicatedCustomersData);
              setOpenDuplicityModal(true);
              return;
            }
          }
        }
      }

      // Email solo obligatorio si algún contrato tiene factura electrónica
      const requireEmail =
        (contractLuzData?.isSelected && contractLuzData?.electronicBill) ||
        (contractGasData?.isSelected && contractGasData?.electronicBill);

      let createdCustomer = null;

      // Solo crear cliente si tenemos datos suficientes (o si no es borrador)
      if (shouldCreateCustomer) {
        const customerResponse = await authFetch(
          "POST",
          `customers/`,
          { ...customerDataToSend, requireEmail, isDraft },
          jwtToken
        );

        if (customerResponse.ok) {
          createdCustomer = await customerResponse.json();
        } else {
          // Tanto en borrador como en definitivo: no seguir, para no guardar
          // una ficha sin los datos del cliente que el usuario ha escrito.
          try {
            const errorData = await customerResponse.json();
            toast.error(
              errorData?.error?.message ||
                "Error guardando el cliente. Revisa los datos introducidos."
            );
          } catch {
            toast.error("Error guardando el cliente. Revisa los datos introducidos.");
          }
          return;
        }
      }

      //Luz
      if (contractLuzData.isSelected) {
        // Extraer solo los campos necesarios para el backend (excluir isSelected, selectedFiles)
        const { isSelected: _isSelected, selectedFiles: _selectedFiles, ...contractLuzPayload } = contractLuzData;

        const contractLuzResponse = await authFetch(
          "POST",
          `contracts/`,
          {
            ...contractLuzPayload,
            customerId: createdCustomer?.id || null,
            isDraft,
            rateId: contractLuzData.rateId === "" ? null : Number(contractLuzData.rateId),
            companyId: contractLuzData.companyId === "" ? null : Number(contractLuzData.companyId),
          },
          jwtToken
        );

        if (!contractLuzResponse.ok) {
          try {
            const errorData = await contractLuzResponse.json();
            if (errorData?.error?.message) {
              toast.error(errorData.error.message);
            } else {
              toast.error("Error al crear el contrato de Luz.");
            }
          } catch {
            toast.error("Error al crear el contrato de Luz.");
          }
          return;
        }

        const createdContract = await contractLuzResponse.json();

        const luzUploadError = await uploadContractFiles(
          createdContract.uuid,
          contractLuzData.selectedFiles,
          jwtToken
        );
        if (luzUploadError) {
          toast.error(`Contrato de Luz guardado, pero hubo un problema con los documentos: ${luzUploadError}`);
        }

        if (newContractComment.initialComment) {
          const commentFormData = new FormData();
          if (selectedFile) {
            commentFormData.append("contractCommentFile", selectedFile);
          }
          commentFormData.append("text", newContractComment.initialComment);

          try {
            const response = await fetch(
              `${process.env.NEXT_PUBLIC_API_URL}/contract-comments/${createdContract.uuid}`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${jwtToken}`,
                },
                body: commentFormData,
              }
            );

            if (response.ok) {
              setSelectedFile(null);
            } else {
              toast.error("Error al agregar el comentario");
            }
          } catch (error) {
            console.error("Error enviando el comentario:", error);
          }
        }
      }

      //Gas
      if (contractGasData.isSelected) {
        // Extraer solo los campos necesarios para el backend (excluir isSelected, selectedFiles)
        const { isSelected: _isSelected, selectedFiles: _selectedFiles, ...contractGasPayload } = contractGasData;

        const contractGasResponse = await authFetch(
          "POST",
          `contracts/`,
          {
            ...contractGasPayload,
            customerId: createdCustomer?.id || null,
            isDraft,
            rateId: contractGasData.rateId === "" ? null : Number(contractGasData.rateId),
            companyId: contractGasData.companyId === "" ? null : Number(contractGasData.companyId),
          },
          jwtToken
        );

        if (contractGasResponse.ok) {
          const createdContract = await contractGasResponse.json();

          const gasUploadError = await uploadContractFiles(
            createdContract.uuid,
            contractGasData.selectedFiles,
            jwtToken
          );
          if (gasUploadError) {
            toast.error(`Contrato de Gas guardado, pero hubo un problema con los documentos: ${gasUploadError}`);
          }

          if (newContractComment.initialComment) {
            const formData = new FormData();
            if (selectedFile) {
              formData.append("contractCommentFile", selectedFile);
            }
            formData.append("text", newContractComment.initialComment);

            try {
              const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL}/contract-comments/${createdContract.uuid}`,
                {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${jwtToken}`,
                  },
                  body: formData,
                }
              );

              if (response.ok) {
                setSelectedFile(null);
              } else {
                toast.error("Error al agregar el comentario");
              }
            } catch (error) {
              console.error("Error enviando el comentario:", error);
            }
          }
        } else {
          try {
            const errorData = await contractGasResponse.json();
            if (errorData?.error?.message) {
              toast.error(errorData.error.message);
            } else {
              toast.error("Error al crear el contrato de Gas.");
            }
          } catch {
            toast.error("Error al crear el contrato de Gas.");
          }
          return;
        }
      }

      // Limpiar borrador al crear exitosamente
      clearDraft();
      toast.success(isDraft ? "Borrador guardado con éxito" : "Contratos creados con éxito");

      router.push("/contratos");
    } catch (error) {
      console.error("Error creando el contrato:", error);
      toast.error("Error de conexión. Por favor, inténtalo de nuevo.");
    }
  };

  const confirmCreation = async () => {
    setIsConfirmed(true);
    setOpenDuplicityModal(false);
  };

  useEffect(() => {
    if (isConfirmed) {
      handleCreateContract(false);
    }
  }, [isConfirmed]);

  return (
    <div className="min-h-screen p-4 sm:p-8 pb-24">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-2">
            <button
              onClick={() => router.back()}
              className="w-10 h-10 rounded-full neumorphic-button flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            >
              <span className="material-icons-outlined">arrow_back</span>
            </button>
            <div className="flex-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-slate-100">
                Nuevo Contrato de Energía
              </h1>
              <div className="flex items-center gap-4">
                <p className="text-slate-500 dark:text-slate-400">
                  Completa los datos del cliente y selecciona el tipo de contrato
                </p>
                <AutoSaveIndicator lastSavedText={getLastSavedText()} />
              </div>
            </div>
          </div>
        </div>

        {/* Customer Form */}
        <CreateCustomerForm
          customerData={customerData}
          onCustomerUpdate={handleCustomerUpdate}
          documentType={documentType}
          onDocumentTypeChange={handleSelectChange}
          electronicBill={
            (contractLuzData?.isSelected && contractLuzData?.electronicBill) ||
            (contractGasData?.isSelected && contractGasData?.electronicBill)
          }
        />

        {/* Contract Forms */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <CreateContractForm
            key={`luz-${formInstanceKey}`}
            contractType="Luz"
            companies={companies}
            onContractUpdate={handleContractLuzUpdate}
            initialData={contractLuzData}
          />

          <CreateContractForm
            key={`gas-${formInstanceKey}`}
            contractType="Gas"
            companies={companies}
            onContractUpdate={handleContractGasUpdate}
            initialData={contractGasData}
          />
        </div>

        {/* Comment Section */}
        <div className="neumorphic-card p-6 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-neumorphic-light-lg dark:shadow-neumorphic-dark-lg bg-purple-500 bg-opacity-10">
              <span className="material-icons-outlined text-purple-500">comment</span>
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Comentario Inicial</h3>
          </div>

          <textarea
            id="comments"
            rows="4"
            className="w-full neumorphic-card-inset px-4 py-3 rounded-lg border-none focus:outline-none bg-transparent text-slate-800 dark:text-slate-200 mb-4"
            placeholder="Escribe un comentario inicial para el contrato..."
            value={newContractComment.initialComment}
            onChange={(e) =>
              setNewContractComment({ ...newContractComment, initialComment: e.target.value })
            }
          ></textarea>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              Adjuntar Archivo
            </label>
            <div className="flex items-center gap-3">
              <label
                htmlFor="file"
                className="px-4 py-2 rounded-lg neumorphic-button text-slate-600 dark:text-slate-400 font-medium cursor-pointer flex items-center gap-2"
              >
                <span className="material-icons-outlined text-sm">attach_file</span>
                Seleccionar archivo
              </label>
              <input
                type="file"
                id="file"
                onChange={(e) => setSelectedFile(e.target.files[0])}
                className="hidden"
              />
              {selectedFile && (
                <span className="text-sm text-slate-600 dark:text-slate-400">{selectedFile.name}</span>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-end mb-20">
          <button
            onClick={() => router.back()}
            className="px-6 py-3 rounded-lg neumorphic-button font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={() => handleCreateContract(true)}
            className="px-6 py-3 rounded-lg neumorphic-button font-semibold text-yellow-600 hover:text-yellow-700 transition-colors flex items-center justify-center gap-2"
          >
            <span className="material-icons-outlined">save</span>
            Guardar como Borrador
          </button>
          <button
            onClick={() => handleCreateContract(false)}
            className="px-6 py-3 rounded-lg bg-primary text-white font-semibold neumorphic-button hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
          >
            <span className="material-icons-outlined">check</span>
            Crear Contrato
          </button>
        </div>
      </div>

      {/* Modal de duplicados */}
      {openDuplicityModal && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/50 z-[70] p-4"
        >
          <ConfirmContractModal
            duplicatedCustomers={duplicatedCustomers}
            openDuplicityModal={openDuplicityModal}
            setOpenDuplicityModal={setOpenDuplicityModal}
            confirmCreation={confirmCreation}
          />
        </div>
      )}

      {/* Modal de restauración de borrador */}
      <RestoreDraftModal
        isOpen={showRestoreModal}
        onRestore={handleRestoreDraft}
        onDiscard={handleDiscardDraft}
        lastSaved={lastSaved}
      />
    </div>
  );
}
