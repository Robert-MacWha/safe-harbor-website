<script lang="ts">
    import Directory from "../+page.svelte";

    let { data } = $props();
</script>

<Directory {data} />
