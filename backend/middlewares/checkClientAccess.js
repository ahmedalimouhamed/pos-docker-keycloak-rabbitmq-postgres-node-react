export function checkClientAccess(req, res, next) {
    try {
        const token = req.kauth?.grant?.access_token?.content;

        if (!token) {
            return res.status(401).send("Token missing");
        }

        // 👉 Vérification des clients autorisés
        if (
            !(
                token.resource_access?.["pos-frontend"] ||
                token.resource_access?.["pos-backend"]
            )
        ) {
            return res.status(403).send("Access denied: client not authorized");
        }

        next();

    } catch (err) {
        console.error("Client access check error:", err);
        res.status(500).send("Server error in authorization");
    }
}
