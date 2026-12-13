// 将独立 admissible 下界层组合为一个 HTM 下界查询器。

function validateLayer(layer, index) {
    if (!layer || typeof layer !== "object") {
        throw new TypeError(`下界层 ${index} 必须是对象`);
    }
    if (typeof layer.name !== "string" || !layer.name) {
        throw new TypeError(`下界层 ${index} 必须有非空 name`);
    }
    if (layer.admissible !== true) {
        throw new TypeError(`下界层 ${layer.name} 必须明确声明 admissible: true`);
    }
    if (typeof layer.query !== "function") {
        throw new TypeError(`下界层 ${layer.name} 必须提供 query(state)`);
    }
}

function reportError(onLayerError, layer, error) {
    if (typeof onLayerError !== "function") return;
    try {
        onLayerError({ layer: layer.name, error });
    } catch {
        // 诊断回调不能中断搜索或改变下界。
    }
}

/**
 * 同步组合多个全局 HTM 可采纳下界。
 * query 返回 null/undefined 表示本层当前不可用；统一退回其他有效层和 0。
 */
export function createLayeredHtmBound({ layers = [], onLayerError } = {}) {
    if (!Array.isArray(layers)) throw new TypeError("layers 必须是数组");
    const names = new Set();
    for (let index = 0; index < layers.length; index++) {
        const layer = layers[index];
        validateLayer(layer, index);
        if (names.has(layer.name)) throw new TypeError(`下界层名称重复：${layer.name}`);
        names.add(layer.name);
    }

    const lowerBound = (state) => {
        let strongest = 0;
        for (const layer of layers) {
            let value;
            try {
                value = layer.query(state);
            } catch (error) {
                reportError(onLayerError, layer, error);
                continue;
            }
            if (value === null || value === undefined) continue;
            if (!Number.isInteger(value) || value < 0) {
                reportError(onLayerError, layer, new RangeError(`下界层 ${layer.name} 返回无效距离`));
                continue;
            }
            strongest = Math.max(strongest, value);
        }
        return strongest;
    };

    // 分片层带前沿预取：任一层的必需分片缺失时返回 true，搜索可在节点内等待。
    const prefetchers = layers.filter((layer) => typeof layer.prefetch === "function");
    const idlers = layers.filter((layer) => typeof layer.whenIdle === "function");
    const prefetch = prefetchers.length === 0
        ? null
        : (state) => {
            let missing = false;
            for (const layer of prefetchers) {
                try {
                    if (layer.prefetch(state)) missing = true;
                } catch (error) {
                    reportError(onLayerError, layer, error);
                }
            }
            return missing;
        };
    const whenIdle = idlers.length === 0
        ? null
        : () => Promise.all(idlers.map((layer) => layer.whenIdle())).then(() => undefined);

    return Object.freeze({
        lowerBound,
        layers: Object.freeze(layers.map(({ name }) => name)),
        prefetch,
        whenIdle,
    });
}
