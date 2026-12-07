"use client";
import { useState, useEffect } from "react";
import { AiFillFile } from "react-icons/ai";
import { getCookie } from "cookies-next";
import { authGetFetch, authFetch } from "@/helpers/server-fetch.helper";
import { toast } from "react-toastify";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, UPLOAD_TIMEOUT_MS, oversizedFilesMessage, readUploadError } from "@/helpers/upload.helper";

export default function ContractDocuments({ contractUuid, documentation }) {
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const getContractDocuments = async () => {
    if (!contractUuid) return;

    const jwtToken = getCookie("factura-token");
    try {
      const response = await authGetFetch(
        `contract-documents/contract/${contractUuid}`,
        jwtToken
      );

      if (response.ok) {
        const documents = await response.json();
        setFiles(documents);
      } else {
        toast.error("Error al obtener los documentos del contrato");
      }
    } catch (error) {
      console.error("Error al obtener los documentos:", error);
      toast.error("Error de conexión al cargar documentos");
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();

    if (!selectedFile) {
      toast.warning("Por favor selecciona un archivo para subir.");
      return;
    }

    if (!contractUuid) {
      toast.error("Error: No se ha identificado el contrato.");
      return;
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      toast.error(oversizedFilesMessage([selectedFile]));
      return;
    }

    setUploading(true);

    const formData = new FormData();
    formData.append("contractDocument", selectedFile);
    formData.append("contractUuid", contractUuid);

    const jwtToken = getCookie("factura-token");

    // AbortController evita que el botón quede en "Subiendo..." indefinidamente si el backend cuelga
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/contract-documents/`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${jwtToken}`,
          },
          body: formData,
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);

      if (response.ok) {
        toast.success("Archivo subido con éxito");
        setSelectedFile(null);
        const fileInput = document.getElementById("file-upload");
        if (fileInput) fileInput.value = "";
        await getContractDocuments();
      } else {
        toast.error(await readUploadError(response));
      }
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === "AbortError") {
        toast.error("La subida tardó demasiado. Por favor, inténtalo de nuevo.");
      } else {
        console.error("Error al subir el archivo:", error);
        toast.error("Error de conexión. Por favor, inténtalo de nuevo.");
      }
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    getContractDocuments();
  }, [contractUuid]);

  const handleFileView = (fileUrl) => {
    window.open(fileUrl, "_blank");
  };

  const handleFileDelete = async (documentUuid) => {
    const jwtToken = getCookie("factura-token");

    if (confirm("¿Estás seguro de que deseas eliminar este archivo?")) {
      try {
        const response = await authFetch(
          "DELETE",
          `contract-documents/`,
          { contractDocumentUuid: documentUuid },
          jwtToken
        );

        if (response.ok) {
          toast.success("Documento eliminado con éxito.");
          getContractDocuments();
        } else {
          toast.error("Error al eliminar el documento.");
        }
      } catch (error) {
        console.error("Error al eliminar el documento:", error);
        toast.error("Error de conexión al eliminar documento.");
      }
    }
  };

  return (
    <div className="neumorphic-card p-6 rounded-xl">
      {/* Mostrar los tipos de documentación requeridos */}
      {documentation && documentation.length > 0 && (
        <div className="neumorphic-card-inset p-4 rounded-lg mb-6">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
            <span className="material-icons-outlined text-primary text-lg">checklist</span>
            Documentación Requerida
          </h3>
          <ul className="space-y-1">
            {documentation.map((doc, index) => (
              <li key={index} className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <span className="material-icons-outlined text-xs text-slate-400">check_circle_outline</span>
                {doc}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upload form */}
      <form onSubmit={handleFileUpload} className="mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <input
              type="file"
              id="file-upload"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files[0] || null;
                if (file && file.size > MAX_UPLOAD_BYTES) {
                  toast.error(oversizedFilesMessage([file]));
                  e.target.value = "";
                  setSelectedFile(null);
                  return;
                }
                setSelectedFile(file);
              }}
            />
            <label
              htmlFor="file-upload"
              className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-lg neumorphic-button cursor-pointer text-slate-600 dark:text-slate-400 font-medium hover:text-primary transition-colors"
            >
              <span className="material-icons-outlined">upload_file</span>
              {selectedFile ? selectedFile.name : "Seleccionar archivo"}
            </label>
          </div>
          <button
            type="submit"
            className="px-6 py-3 rounded-lg bg-primary text-white font-semibold neumorphic-button hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            disabled={uploading || !selectedFile}
          >
            {uploading ? (
              <>
                <span className="material-icons-outlined animate-spin">refresh</span>
                Subiendo...
              </>
            ) : (
              <>
                <span className="material-icons-outlined">cloud_upload</span>
                Subir
              </>
            )}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Tamaño máximo por archivo: {MAX_UPLOAD_MB} MB
        </p>
      </form>

      {/* Files list */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
          <span className="material-icons-outlined text-primary text-lg">description</span>
          Documentos ({files.length})
        </h3>

        {files.length > 0 ? (
          <div className="space-y-2">
            {files.map((file) => (
              <div
                key={file.uuid}
                className="neumorphic-card-inset p-4 rounded-lg flex items-center justify-between group"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-lg neumorphic-card flex items-center justify-center flex-shrink-0">
                    <AiFillFile size={20} className="text-yellow-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {file.fileName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(file.createdAt).toLocaleDateString("es-ES", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-3">
                  <button
                    onClick={() => handleFileView(file.documentUri)}
                    className="w-9 h-9 rounded-lg neumorphic-button flex items-center justify-center text-blue-500 hover:text-blue-600 transition-colors"
                    title="Ver documento"
                  >
                    <span className="material-icons-outlined text-lg">visibility</span>
                  </button>
                  <button
                    onClick={() => handleFileDelete(file.uuid)}
                    className="w-9 h-9 rounded-lg neumorphic-button flex items-center justify-center text-red-500 hover:text-red-600 transition-colors"
                    title="Eliminar documento"
                  >
                    <span className="material-icons-outlined text-lg">delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="neumorphic-card-inset p-8 rounded-lg text-center">
            <span className="material-icons-outlined text-5xl text-slate-400 mb-3">folder_off</span>
            <p className="text-slate-600 dark:text-slate-400 font-medium">
              No hay documentos disponibles
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-500 mt-1">
              Sube el primer documento usando el botón de arriba
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
