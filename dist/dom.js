export function element(id) {
    const node = document.getElementById(id);
    if (!node)
        throw Error('Missing element #' + id);
    return node;
}
